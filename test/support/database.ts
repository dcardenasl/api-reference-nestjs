import { readdirSync, readFileSync } from 'node:fs';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import pg from 'pg';

const migrations = new URL('../../prisma/migrations/', import.meta.url);

export interface TestDatabase {
  url: string;
  stop(): Promise<void>;
}

/** Starts a PostgreSQL 19 container and applies every prisma/migrations/*\/migration.sql in order. */
export async function startDatabase(): Promise<TestDatabase> {
  const container = await new PostgreSqlContainer('postgres:19').start();
  const url = container.getConnectionUri();
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const names = readdirSync(migrations, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    for (const name of names) {
      await client.query(
        readFileSync(new URL(`${name}/migration.sql`, migrations), 'utf8'),
      );
    }
  } finally {
    await client.end();
  }
  return {
    url,
    stop: async () => {
      await container.stop();
    },
  };
}

/** Environment of the A.7 variables pointing at a test database. */
export function testEnv(url: string): Record<string, string> {
  return {
    DATABASE_URL: url,
    JWT_SECRET: 'test-secret-test-secret-test-secret-0123',
    ADMIN_EMAIL: 'admin@example.com',
    ADMIN_PASSWORD: 'admin-password-123',
  };
}
