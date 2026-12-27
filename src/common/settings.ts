/** Settings every implementation accepts (Annex A.7). */
export interface Settings {
  databaseUrl: string;
  /** Maximum connections of the PostgreSQL pool; absent means DEFAULT_DB_POOL_SIZE. */
  dbPoolSize?: number;
  jwtSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlSeconds: number;
  adminEmail: string;
  adminPassword: string;
}

export const DEFAULT_DB_POOL_SIZE = 10;

export const SETTINGS = Symbol('SETTINGS');

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (value === undefined || value === '') {
    throw new Error(`${name} is required`);
  }
  return value;
}

function positiveInteger(
  env: NodeJS.ProcessEnv,
  name: string,
  fallback: number,
): number {
  const raw = env[name];
  if (raw === undefined || raw === '') {
    return fallback;
  }
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new Error(`${name} must be a positive integer`);
  }
  return Number(raw);
}

export function loadSettings(env: NodeJS.ProcessEnv): Settings {
  const jwtSecret = required(env, 'JWT_SECRET');
  if (jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must have at least 32 characters');
  }
  return {
    databaseUrl: required(env, 'DATABASE_URL'),
    dbPoolSize: positiveInteger(env, 'DB_POOL_SIZE', DEFAULT_DB_POOL_SIZE),
    jwtSecret,
    accessTokenTtlSeconds: positiveInteger(
      env,
      'ACCESS_TOKEN_TTL_SECONDS',
      900,
    ),
    refreshTokenTtlSeconds: positiveInteger(
      env,
      'REFRESH_TOKEN_TTL_SECONDS',
      604800,
    ),
    adminEmail: required(env, 'ADMIN_EMAIL'),
    adminPassword: required(env, 'ADMIN_PASSWORD'),
  };
}
