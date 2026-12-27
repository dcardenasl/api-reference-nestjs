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

describe('application against an empty database', () => {
  let database: TestDatabase;
  let app: INestApplication;

  beforeAll(async () => {
    database = await startDatabase();
    Object.assign(process.env, testEnv(database.url));
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    await database?.stop();
  });

  it('serves GET /api/v1/health without a token', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('has the migrated tables and enforces the case-insensitive unique email', async () => {
    const client = new pg.Client({ connectionString: database.url });
    await client.connect();
    try {
      const { rows } = await client.query<{ n: string }>(
        "SELECT count(*) AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('users','refresh_tokens','categories','products','audit_entries','jobs')",
      );
      expect(rows[0]?.n).toBe('6');
      const insert = (id: string, email: string) =>
        client.query(
          "INSERT INTO users (id, email, name, password_hash, role) VALUES ($1, $2, 'n', 'h', 'user')",
          [id, email],
        );
      await insert('00000000-0000-4000-8000-000000000001', 'A@Example.com');
      await expect(
        insert('00000000-0000-4000-8000-000000000002', 'a@example.COM'),
      ).rejects.toThrow(/users_email_lower_uq/);
    } finally {
      await client.end();
    }
  });
});
