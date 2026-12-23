import { readFileSync } from 'node:fs';

const compose = readFileSync(
  new URL('../compose.yaml', import.meta.url),
  'utf8',
);
const config = readFileSync(
  new URL('../prisma.config.ts', import.meta.url),
  'utf8',
);

describe('compose.yaml', () => {
  it('runs PostgreSQL 19', () => {
    expect(compose).toMatch(/image:\s*postgres:19\b/);
  });

  it('matches the database, user, password and port of the default DATABASE_URL', () => {
    const url = /'(postgresql:\/\/[^']+)'/.exec(config)?.[1];
    expect(url).toBeDefined();
    const parsed = new URL(url as string);
    expect(compose).toContain(`POSTGRES_DB: ${parsed.pathname.slice(1)}`);
    expect(compose).toContain(`POSTGRES_USER: ${parsed.username}`);
    expect(compose).toContain(`POSTGRES_PASSWORD: ${parsed.password}`);
    expect(compose).toMatch(new RegExp(`['"]?${parsed.port}:5432['"]?`));
  });
});
