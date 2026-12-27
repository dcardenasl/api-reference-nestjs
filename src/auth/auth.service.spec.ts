import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import type {
  AuthRepository,
  AuthTx,
  NewToken,
  TokenRecord,
  UserRecord,
} from './auth.repository.js';
import { AuthService, hashPassword, sha256Hex } from './auth.service.js';

const settings = {
  databaseUrl: 'x',
  jwtSecret: 'unit-secret-unit-secret-unit-secret-0123',
  accessTokenTtlSeconds: 900,
  refreshTokenTtlSeconds: 3600,
  adminEmail: 'a@b.c',
  adminPassword: 'p',
};

/** In-memory repository. `transaction` snapshots the state and restores it when the work throws. */
class FakeRepository {
  users: UserRecord[] = [];
  tokens: (TokenRecord & { tokenHash: string })[] = [];
  locked: string[] = [];
  committed = 0;
  rolledBack = 0;

  findUserByEmail(email: string) {
    return Promise.resolve(
      this.users.find((u) => u.email.toLowerCase() === email.toLowerCase()) ??
        null,
    );
  }
  insertRefreshToken(token: NewToken) {
    this.tokens.push({ ...token, revokedAt: null });
    return Promise.resolve();
  }
  findRefreshToken(hash: string) {
    return Promise.resolve(
      this.tokens.find((t) => t.tokenHash === hash) ?? null,
    );
  }
  revokeFamily(familyId: string, at: Date) {
    for (const t of this.tokens)
      if (t.familyId === familyId && !t.revokedAt) t.revokedAt = at;
    return Promise.resolve();
  }
  async transaction<T>(work: (tx: AuthTx) => Promise<T>): Promise<T> {
    const snapshot = this.tokens.map((t) => ({ ...t }));
    const tx: AuthTx = {
      lockRefreshToken: (hash) => {
        this.locked.push(hash);
        return this.findRefreshToken(hash);
      },
      findUserById: (id) =>
        Promise.resolve(this.users.find((u) => u.id === id) ?? null),
      revokeToken: (id, at) => {
        this.tokens.find((t) => t.id === id)!.revokedAt = at;
        return Promise.resolve();
      },
      revokeFamily: (familyId, at) => this.revokeFamily(familyId, at),
      insertRefreshToken: (token) => this.insertRefreshToken(token),
    };
    try {
      const result = await work(tx);
      this.committed++;
      return result;
    } catch (error) {
      this.tokens = snapshot;
      this.rolledBack++;
      throw error;
    }
  }
}

describe('AuthService', () => {
  let repo: FakeRepository;
  let service: AuthService;
  let jwt: JwtService;

  beforeAll(async () => {
    jwt = new JwtService({ secret: settings.jwtSecret });
  });

  beforeEach(async () => {
    repo = new FakeRepository();
    repo.users.push(
      {
        id: 'u1',
        email: 'user@example.com',
        passwordHash: await hashPassword('correct-password'),
        role: 'user',
        active: true,
      },
      {
        id: 'u2',
        email: 'off@example.com',
        passwordHash: await hashPassword('correct-password'),
        role: 'user',
        active: false,
      },
    );
    service = new AuthService(repo as unknown as AuthRepository, jwt, settings);
  });

  it('hashes passwords with argon2id', async () => {
    expect(repo.users[0]!.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it('login issues a JWT with sub, role and exp, and stores only the SHA-256 of the refresh token', async () => {
    const pair = await service.login('USER@example.com', 'correct-password');
    const claims = await jwt.verifyAsync<{
      sub: string;
      role: string;
      exp: number;
    }>(pair.access_token);
    expect(claims).toMatchObject({ sub: 'u1', role: 'user' });
    expect(claims.exp).toBeTypeOf('number');
    expect(pair.token_type).toBe('Bearer');
    expect(pair.expires_in).toBe(900);
    expect(pair.refresh_token.length).toBeGreaterThanOrEqual(32);
    expect(repo.tokens).toHaveLength(1);
    expect(repo.tokens[0]!.tokenHash).toBe(sha256Hex(pair.refresh_token));
    expect(repo.tokens[0]!.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(repo.tokens)).not.toContain(pair.refresh_token);
  });

  it.each([
    ['unknown email', 'nobody@example.com', 'correct-password'],
    ['wrong password', 'user@example.com', 'wrong'],
    ['inactive user', 'off@example.com', 'correct-password'],
  ])('login rejects %s with the same 401', async (_name, email, password) => {
    const error = await service.login(email, password).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UnauthorizedException);
    expect((error as UnauthorizedException).getResponse()).toEqual(
      new UnauthorizedException('Invalid credentials.').getResponse(),
    );
    expect(repo.tokens).toHaveLength(0);
  });

  it('refresh locks the token row and rotates it inside one transaction', async () => {
    const first = await service.login('user@example.com', 'correct-password');
    const second = await service.refresh(first.refresh_token);
    expect(repo.locked).toEqual([sha256Hex(first.refresh_token)]);
    expect(second.refresh_token).not.toBe(first.refresh_token);
    const [old, next] = repo.tokens;
    expect(old!.revokedAt).not.toBeNull();
    expect(next!.revokedAt).toBeNull();
    expect(next!.familyId).toBe(old!.familyId);
    expect(next!.tokenHash).toBe(sha256Hex(second.refresh_token));
  });

  it('reusing a rotated token is 401, revokes the whole family and the revocation is committed', async () => {
    const first = await service.login('user@example.com', 'correct-password');
    const second = await service.refresh(first.refresh_token);
    const before = repo.committed;
    await expect(service.refresh(first.refresh_token)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(repo.rolledBack).toBe(0);
    expect(repo.committed).toBe(before + 1);
    expect(repo.tokens.every((t) => t.revokedAt !== null)).toBe(true);
    await expect(service.refresh(second.refresh_token)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects unknown and expired refresh tokens', async () => {
    await expect(service.refresh('nope')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    const pair = await service.login('user@example.com', 'correct-password');
    repo.tokens[0]!.expiresAt = new Date(Date.now() - 1000);
    await expect(service.refresh(pair.refresh_token)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('a user deactivated or deleted after login cannot refresh', async () => {
    const pair = await service.login('user@example.com', 'correct-password');
    repo.users[0]!.active = false;
    await expect(service.refresh(pair.refresh_token)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    const other = await service
      .login('user@example.com', 'correct-password')
      .catch(() => null);
    expect(other).toBeNull();
    repo.users.splice(0, 1);
    await expect(service.refresh(pair.refresh_token)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('logout revokes the family; an unknown token is a no-op', async () => {
    const first = await service.login('user@example.com', 'correct-password');
    const second = await service.refresh(first.refresh_token);
    await service.logout(second.refresh_token);
    expect(repo.tokens.every((t) => t.revokedAt !== null)).toBe(true);
    await expect(service.refresh(second.refresh_token)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(service.logout('unknown-token')).resolves.toBeUndefined();
  });

  it('argon2 verifies the stored hash', async () => {
    await expect(
      argon2.verify(repo.users[0]!.passwordHash, 'correct-password'),
    ).resolves.toBe(true);
  });
});
