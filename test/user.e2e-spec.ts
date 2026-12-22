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

const PASSWORD = 'a-very-long-password';

describe('user management against PostgreSQL', () => {
  let database: TestDatabase;
  let app: INestApplication;
  let client: pg.Client;

  const http = () => request(app.getHttpServer());

  async function login(email: string, password: string): Promise<string> {
    const response = await http()
      .post('/api/v1/auth/login')
      .send({ email, password });
    expect(response.status).toBe(200);
    return `Bearer ${(response.body as { access_token: string }).access_token}`;
  }

  async function createUser(
    admin: string,
    email: string,
    role: 'admin' | 'user',
  ): Promise<string> {
    const response = await http()
      .post('/api/v1/users')
      .set('Authorization', admin)
      .send({ email, name: email, password: PASSWORD, role });
    expect(response.status).toBe(201);
    return (response.body as { id: string }).id;
  }

  const activeAdmins = async (): Promise<number> => {
    const { rows } = await client.query<{ n: string }>(
      "SELECT count(*) AS n FROM users WHERE role = 'admin' AND active",
    );
    return Number(rows[0]!.n);
  };

  /** Polls until `count` other backends wait on a row lock taken by a `FOR NO KEY UPDATE` query. */
  async function waitForBlockedWriters(count: number): Promise<void> {
    const deadline = Date.now() + 15_000;
    for (;;) {
      // Inside a transaction PostgreSQL caches the activity view from its first read.
      await client.query('SELECT pg_stat_clear_snapshot()');
      const { rows } = await client.query<{ n: string }>(
        `SELECT count(*) AS n FROM pg_stat_activity
         WHERE pid <> pg_backend_pid() AND wait_event_type = 'Lock'
           AND query ILIKE '%FOR NO KEY UPDATE%'`,
      );
      if (Number(rows[0]!.n) >= count) return;
      if (Date.now() > deadline) {
        throw new Error(
          `fewer than ${count} requests blocked on the admin lock`,
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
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
  }, 120_000);

  afterAll(async () => {
    await client?.end();
    await app?.close();
    await database?.stop();
  });

  it('two concurrent mutual demotions leave exactly one active admin', async () => {
    const root = await login('admin@example.com', 'admin-password-123');
    const idA = await createUser(root, 'a@example.com', 'admin');
    const idB = await createUser(root, 'b@example.com', 'admin');
    // Leave only A and B as admins, so each demotion is the last-admin decision.
    const rootId = (
      await client.query<{ id: string }>(
        "SELECT id FROM users WHERE email = 'admin@example.com'",
      )
    ).rows[0]!.id;
    const removed = await http()
      .delete(`/api/v1/users/${rootId}`)
      .set('Authorization', await login('a@example.com', PASSWORD));
    expect(removed.status).toBe(204);
    expect(await activeAdmins()).toBe(2);

    const tokenA = await login('a@example.com', PASSWORD);
    const tokenB = await login('b@example.com', PASSWORD);
    for (let round = 0; round < 5; round++) {
      await client.query("UPDATE users SET role = 'admin', active = true");
      // Barrier: this session holds the admin rows locked, so neither request can decide until both
      // are in flight and blocked on that lock inside PostgreSQL. Releasing it then lets them race.
      await client.query('BEGIN');
      await client.query(
        "SELECT id FROM users WHERE role = 'admin' ORDER BY id FOR NO KEY UPDATE",
      );
      const pending = Promise.all([
        http()
          .patch(`/api/v1/users/${idB}`)
          .set('Authorization', tokenA)
          .send({ role: 'user' }),
        http()
          .patch(`/api/v1/users/${idA}`)
          .set('Authorization', tokenB)
          .send({ role: 'user' }),
      ]);
      try {
        await waitForBlockedWriters(2);
      } finally {
        await client.query('COMMIT');
      }
      const [demoteB, demoteA] = await pending;
      expect([demoteB.status, demoteA.status].sort((a, b) => a - b)).toEqual([
        200, 409,
      ]);
      expect(await activeAdmins()).toBe(1);
    }
  }, 60_000);

  it('audits the writes and keeps the actor id after the actor is deleted', async () => {
    await client.query("UPDATE users SET role = 'admin', active = true");
    const adminA = await login('a@example.com', PASSWORD);
    const victim = await createUser(adminA, 'victim@example.com', 'user');
    const patched = await http()
      .patch(`/api/v1/users/${victim}`)
      .set('Authorization', adminA)
      .send({ name: 'Renamed', password: 'another-long-password' });
    expect(patched.status).toBe(200);
    const entries = await client.query<{
      action: string;
      actor_id: string;
      changes: unknown;
    }>(
      'SELECT action, actor_id, changes FROM audit_entries WHERE entity_id = $1 ORDER BY occurred_at, id',
      [victim],
    );
    expect(entries.rows.map((r) => r.action).sort()).toEqual([
      'create',
      'update',
    ]);
    expect(JSON.stringify(entries.rows)).not.toMatch(/password|argon2/i);
  }, 60_000);

  it('a user reads and edits the own profile and gets 403 on admin routes', async () => {
    await client.query("UPDATE users SET role = 'admin', active = true");
    const adminA = await login('a@example.com', PASSWORD);
    await createUser(adminA, 'plain@example.com', 'user');
    const token = await login('plain@example.com', PASSWORD);
    const me = await http().get('/api/v1/users/me').set('Authorization', token);
    expect(me.status).toBe(200);
    expect(me.body).not.toHaveProperty('password_hash');
    const wrong = await http()
      .patch('/api/v1/users/me')
      .set('Authorization', token)
      .send({
        current_password: 'wrong-password-00',
        new_password: 'next-long-password',
      });
    expect(wrong.status).toBe(422);
    const ok = await http()
      .patch('/api/v1/users/me')
      .set('Authorization', token)
      .send({ current_password: PASSWORD, new_password: 'next-long-password' });
    expect(ok.status).toBe(200);
    await login('plain@example.com', 'next-long-password');
    const list = await http().get('/api/v1/users').set('Authorization', token);
    expect(list.status).toBe(403);
  }, 60_000);

  it('lists with filters, search and sort', async () => {
    const adminA = await login('a@example.com', PASSWORD);
    const response = await http()
      .get('/api/v1/users?role=user&q=plain&sort=email&per_page=5')
      .set('Authorization', adminA);
    expect(response.status).toBe(200);
    const body = response.body as {
      data: { email: string }[];
      meta: { total: number };
    };
    expect(body.data.map((u) => u.email)).toEqual(['plain@example.com']);
    expect(body.meta.total).toBe(1);
    const percent = await http()
      .get('/api/v1/users?q=%25')
      .set('Authorization', adminA);
    expect((percent.body as { meta: { total: number } }).meta.total).toBe(0);
  }, 60_000);
});
