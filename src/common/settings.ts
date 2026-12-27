/** Settings every implementation accepts (Annex A.7). */
export interface Settings {
  databaseUrl: string;
  jwtSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlSeconds: number;
  adminEmail: string;
  adminPassword: string;
}

export const SETTINGS = Symbol('SETTINGS');

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (value === undefined || value === '') {
    throw new Error(`${name} is required`);
  }
  return value;
}

function seconds(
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
    jwtSecret,
    accessTokenTtlSeconds: seconds(env, 'ACCESS_TOKEN_TTL_SECONDS', 900),
    refreshTokenTtlSeconds: seconds(env, 'REFRESH_TOKEN_TTL_SECONDS', 604800),
    adminEmail: required(env, 'ADMIN_EMAIL'),
    adminPassword: required(env, 'ADMIN_PASSWORD'),
  };
}
