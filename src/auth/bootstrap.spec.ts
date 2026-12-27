import { Test } from '@nestjs/testing';
import * as argon2 from 'argon2';
import { CommonModule } from '../common/common.module.js';
import { loadSettings } from '../common/settings.js';
import type { AuthRepository } from './auth.repository.js';
import { AdminBootstrap } from './bootstrap.js';

const settings = {
  databaseUrl: 'x',
  jwtSecret: 'x'.repeat(32),
  accessTokenTtlSeconds: 900,
  refreshTokenTtlSeconds: 3600,
  adminEmail: 'Admin@Example.com',
  adminPassword: 'admin-password-123',
};

function repository(count: number, createUser = vi.fn()) {
  return {
    countUsers: vi.fn().mockResolvedValue(count),
    createUser,
  };
}

describe('admin bootstrap', () => {
  it('creates the admin from ADMIN_EMAIL and ADMIN_PASSWORD when there are no users', async () => {
    const repo = repository(0);
    await new AdminBootstrap(
      repo as unknown as AuthRepository,
      settings,
    ).onApplicationBootstrap();
    expect(repo.createUser).toHaveBeenCalledTimes(1);
    const user = repo.createUser.mock.calls[0]![0] as {
      email: string;
      role: string;
      passwordHash: string;
    };
    expect(user.email).toBe('admin@example.com');
    expect(user.role).toBe('admin');
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    await expect(
      argon2.verify(user.passwordHash, 'admin-password-123'),
    ).resolves.toBe(true);
  });

  it('never touches an existing database', async () => {
    const repo = repository(1);
    await new AdminBootstrap(
      repo as unknown as AuthRepository,
      settings,
    ).onApplicationBootstrap();
    expect(repo.createUser).not.toHaveBeenCalled();
  });

  it('is idempotent when another instance created the admin first', async () => {
    const repo = repository(0, vi.fn().mockRejectedValue({ code: 'P2002' }));
    await expect(
      new AdminBootstrap(
        repo as unknown as AuthRepository,
        settings,
      ).onApplicationBootstrap(),
    ).resolves.toBeUndefined();
  });

  it('propagates any other failure', async () => {
    const repo = repository(0, vi.fn().mockRejectedValue(new Error('down')));
    await expect(
      new AdminBootstrap(
        repo as unknown as AuthRepository,
        settings,
      ).onApplicationBootstrap(),
    ).rejects.toThrow('down');
  });

  describe('JWT_SECRET', () => {
    const saved = { ...process.env };
    afterEach(() => {
      process.env = { ...saved };
    });

    const env = (secret: string) => ({
      DATABASE_URL: 'postgresql://u:p@localhost:1/db',
      JWT_SECRET: secret,
      ADMIN_EMAIL: 'a@example.com',
      ADMIN_PASSWORD: 'admin-password-123',
    });

    it('under 32 characters is rejected by the settings', () => {
      expect(() => loadSettings(env('short'))).toThrow(/JWT_SECRET/);
      expect(() => loadSettings(env('x'.repeat(31)))).toThrow(/JWT_SECRET/);
      expect(loadSettings(env('x'.repeat(32))).jwtSecret).toHaveLength(32);
    });

    it('stops the startup of the application module', async () => {
      Object.assign(process.env, env('too-short'));
      await expect(
        Test.createTestingModule({ imports: [CommonModule] }).compile(),
      ).rejects.toThrow(/JWT_SECRET/);
    });
  });
});
