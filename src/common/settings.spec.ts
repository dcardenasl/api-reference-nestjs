import { loadSettings } from './settings.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  JWT_SECRET: 'x'.repeat(32),
  ADMIN_EMAIL: 'admin@example.com',
  ADMIN_PASSWORD: 'secret-password',
};

describe('loadSettings', () => {
  it('reads the A.7 variables and applies the default TTLs', () => {
    expect(loadSettings(base)).toEqual({
      databaseUrl: base.DATABASE_URL,
      jwtSecret: base.JWT_SECRET,
      accessTokenTtlSeconds: 900,
      refreshTokenTtlSeconds: 604800,
      adminEmail: base.ADMIN_EMAIL,
      adminPassword: base.ADMIN_PASSWORD,
    });
  });

  it('accepts TTL overrides', () => {
    const settings = loadSettings({
      ...base,
      ACCESS_TOKEN_TTL_SECONDS: '60',
      REFRESH_TOKEN_TTL_SECONDS: '120',
    });
    expect(settings.accessTokenTtlSeconds).toBe(60);
    expect(settings.refreshTokenTtlSeconds).toBe(120);
  });

  it('rejects a short JWT_SECRET, a missing variable and a bad TTL', () => {
    expect(() => loadSettings({ ...base, JWT_SECRET: 'short' })).toThrow(
      'JWT_SECRET',
    );
    expect(() => loadSettings({ ...base, DATABASE_URL: undefined })).toThrow(
      'DATABASE_URL',
    );
    expect(() =>
      loadSettings({ ...base, ACCESS_TOKEN_TTL_SECONDS: 'abc' }),
    ).toThrow('ACCESS_TOKEN_TTL_SECONDS');
  });
});
