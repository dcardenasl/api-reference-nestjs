import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import {
  startDatabase,
  testEnv,
  type TestDatabase,
} from './support/database.js';

/**
 * Catalog races against PostgreSQL. Each test holds a SHARE lock on a table (reads go through, writes wait), so the
 * competing requests are stopped inside their transactions before it releases them: the race always happens.
 */
describe('catalog races against PostgreSQL', () => {
  let database: TestDatabase;
  let app: INestApplication;
  let client: pg.Client;
  let admin: string;

  const http = () => request(app.getHttpServer());

  async function createCategory(name: string): Promise<string> {
    const response = await http()
      .post('/api/v1/categories')
      .set('Authorization', admin)
      .send({ name });
    expect(response.status).toBe(201);
    return (response.body as { id: string }).id;
  }

  // `then` starts the request: supertest sends nothing until somebody waits for it.
  const createProduct = (categoryId: string, sku: string) =>
    http()
      .post('/api/v1/products')
      .set('Authorization', admin)
      .send({ sku, name: sku, price_cents: 100, category_id: categoryId })
      .then((response) => response);

  const deleteCategory = (id: string) =>
    http()
      .delete(`/api/v1/categories/${id}`)
      .set('Authorization', admin)
      .then((response) => response);

  const count = async (sql: string, values: unknown[]): Promise<number> => {
    const { rows } = await client.query<{ n: string }>(sql, values);
    return Number(rows[0]!.n);
  };

  /** Polls until `expected` other backends of this database wait on a lock. */
  async function waitForBlocked(expected: number): Promise<void> {
    const deadline = Date.now() + 15_000;
    for (;;) {
      // Inside a transaction PostgreSQL caches the activity view from its first read.
      await client.query('SELECT pg_stat_clear_snapshot()');
      const blocked = await count(
        `SELECT count(*) AS n FROM pg_stat_activity
         WHERE datname = current_database() AND pid <> pg_backend_pid() AND wait_event_type = 'Lock'`,
        [],
      );
      if (blocked >= expected) return;
      if (Date.now() > deadline) {
        throw new Error(`fewer than ${expected} requests blocked on a lock`);
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }

  /** Runs `race` while writes to `table` wait, then lets them proceed. */
  async function holdingWrites<T>(
    table: 'products' | 'categories',
    race: () => Promise<T>,
  ): Promise<T> {
    await client.query('BEGIN');
    try {
      await client.query(`LOCK TABLE ${table} IN SHARE MODE`);
      return await race();
    } finally {
      await client.query('COMMIT');
    }
  }

  beforeAll(async () => {
    database = await startDatabase();
    Object.assign(process.env, testEnv(database.url));
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    client = new pg.Client({ connectionString: database.url });
    await client.connect();
    const login = await http()
      .post('/api/v1/auth/login')
      .send({ email: 'admin@example.com', password: 'admin-password-123' });
    admin = `Bearer ${(login.body as { access_token: string }).access_token}`;
  }, 120_000);

  afterAll(async () => {
    await client?.end();
    await app?.close();
    await database?.stop();
  });

  it('concurrent creates with the same sku give one 201 and the rest 409', async () => {
    const categoryId = await createCategory('sku race');
    const attempts = 5;
    // Every request passes the duplicate check and waits at its insert: only the unique index can decide.
    const { pending } = await holdingWrites('products', async () => {
      const pending = Promise.all(
        Array.from({ length: attempts }, (_, i) =>
          createProduct(categoryId, i % 2 ? 'race-1' : 'RACE-1'),
        ),
      );
      await waitForBlocked(attempts);
      return { pending };
    });
    const statuses = (await pending).map((response) => response.status);
    expect(statuses.sort((a, b) => a - b)).toEqual([201, 409, 409, 409, 409]);
    expect(
      await count(
        "SELECT count(*) AS n FROM products WHERE lower(sku) = 'race-1'",
        [],
      ),
    ).toBe(1);
    expect(
      await count(
        `SELECT count(*) AS n FROM audit_entries a JOIN products p ON p.id = a.entity_id
         WHERE p.category_id = $1`,
        [categoryId],
      ),
    ).toBe(1);
  }, 60_000);

  it('a delete that arrives while a product is being created answers 409', async () => {
    const categoryId = await createCategory('create first');
    const { pending } = await holdingWrites('products', async () => {
      const creating = createProduct(categoryId, 'first-1');
      await waitForBlocked(1);
      const deleting = deleteCategory(categoryId);
      await waitForBlocked(2);
      return { pending: Promise.all([creating, deleting]) };
    });
    const [created, deleted] = await pending;
    expect([created.status, deleted.status]).toEqual([201, 409]);
    expect(
      await count('SELECT count(*) AS n FROM products WHERE category_id = $1', [
        categoryId,
      ]),
    ).toBe(1);
  }, 60_000);

  it('a create that arrives while the category is being deleted answers 422', async () => {
    const categoryId = await createCategory('delete first');
    const { pending } = await holdingWrites('categories', async () => {
      const deleting = deleteCategory(categoryId);
      await waitForBlocked(1);
      const creating = createProduct(categoryId, 'late-1');
      await waitForBlocked(2);
      return { pending: Promise.all([deleting, creating]) };
    });
    const [deleted, created] = await pending;
    expect([deleted.status, created.status]).toEqual([204, 422]);
    expect(created.body).toMatchObject({
      errors: [{ field: 'category_id', code: 'unknown_reference' }],
    });
    expect(
      await count('SELECT count(*) AS n FROM products WHERE category_id = $1', [
        categoryId,
      ]),
    ).toBe(0);
  }, 60_000);
});
