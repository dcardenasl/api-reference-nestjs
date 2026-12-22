import {
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { AuditService } from '../audit/audit.service.js';
import { hashPassword } from '../auth/auth.service.js';
import { ValidationException } from '../common/problem.js';
import type {
  NewUser,
  UserPatch,
  UserRepository,
  UserRow,
  UserTx,
} from './user.repository.js';
import { UserService } from './user.service.js';

const ADMIN_A = '11111111-1111-4111-8111-111111111111';
const ADMIN_B = '22222222-2222-4222-8222-222222222222';
const USER_C = '33333333-3333-4333-8333-333333333333';
const MISSING = '99999999-9999-4999-8999-999999999999';
const T0 = new Date('2026-12-01T00:00:00Z');

function row(id: string, role: string, extra: Partial<UserRow> = {}): UserRow {
  return {
    id,
    email: `${id.slice(0, 2)}@example.com`,
    name: `User ${id.slice(0, 2)}`,
    passwordHash: 'hash',
    role,
    active: true,
    createdAt: T0,
    updatedAt: T0,
    ...extra,
  };
}

/**
 * In-memory repository. `transaction` runs one at a time (the row locks of the real one), snapshots the
 * state and restores it when the work throws.
 */
class FakeRepository {
  users: UserRow[] = [];
  tokens: { userId: string; revoked: boolean }[] = [];
  locks: string[][] = [];
  failInsertWith: unknown;
  private queue: Promise<unknown> = Promise.resolve();

  findById(id: string) {
    return Promise.resolve(this.users.find((u) => u.id === id) ?? null);
  }

  list() {
    return Promise.resolve({ rows: this.users, total: this.users.length });
  }

  transaction<T>(work: (tx: UserTx) => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      const users = this.users.map((u) => ({ ...u }));
      const tokens = this.tokens.map((t) => ({ ...t }));
      try {
        return await work(this.tx());
      } catch (error) {
        this.users = users;
        this.tokens = tokens;
        throw error;
      }
    };
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private tx(): UserTx {
    return {
      client: {} as UserTx['client'],
      lockAdminsAnd: (id) => {
        const rows = this.users
          .filter((u) => u.role === 'admin' || u.id === id)
          .sort((a, b) => a.id.localeCompare(b.id));
        this.locks.push(rows.map((r) => r.id));
        return Promise.resolve(rows.map((r) => ({ ...r })));
      },
      lockUser: (id) => {
        const found = this.users.find((u) => u.id === id);
        return Promise.resolve(found ? { ...found } : null);
      },
      emailTaken: (email, exceptId) =>
        Promise.resolve(
          this.users.some(
            (u) =>
              u.email.toLowerCase() === email.toLowerCase() &&
              u.id !== exceptId,
          ),
        ),
      insert: (user: NewUser) => {
        if (this.failInsertWith) return Promise.reject(this.failInsertWith);
        const created = row(user.id, user.role, {
          email: user.email,
          name: user.name,
          passwordHash: user.passwordHash,
        });
        this.users.push(created);
        return Promise.resolve({ ...created });
      },
      update: (id: string, patch: UserPatch, at: Date) => {
        const found = this.users.find((u) => u.id === id)!;
        Object.assign(found, patch, { updatedAt: at });
        return Promise.resolve({ ...found });
      },
      remove: (id) => {
        this.users = this.users.filter((u) => u.id !== id);
        return Promise.resolve();
      },
      revokeRefreshTokens: (userId) => {
        for (const t of this.tokens) if (t.userId === userId) t.revoked = true;
        return Promise.resolve();
      },
    };
  }
}

type AuditRepo = ConstructorParameters<typeof AuditService>[0];
type AuditRow = {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  changes: unknown;
};

describe('UserService', () => {
  let repo: FakeRepository;
  let entries: AuditRow[];
  let service: UserService;

  beforeEach(() => {
    repo = new FakeRepository();
    repo.users = [
      row(ADMIN_A, 'admin'),
      row(ADMIN_B, 'admin'),
      row(USER_C, 'user'),
    ];
    repo.tokens = [ADMIN_A, ADMIN_B, USER_C].map((userId) => ({
      userId,
      revoked: false,
    }));
    entries = [];
    const auditRepo = {
      insert: (_db: unknown, entry: AuditRow) => {
        entries.push(entry);
        return Promise.resolve();
      },
    };
    service = new UserService(
      repo as unknown as UserRepository,
      new AuditService(auditRepo as unknown as AuditRepo),
    );
  });

  const conflict = (promise: Promise<unknown>) =>
    expect(promise).rejects.toBeInstanceOf(ConflictException);

  describe('self protection', () => {
    it('an admin cannot demote their own account', async () => {
      await conflict(service.update(ADMIN_A, ADMIN_A, { role: 'user' }));
      expect(repo.users[0]!.role).toBe('admin');
      expect(entries).toHaveLength(0);
    });

    it('an admin cannot deactivate their own account', async () => {
      await conflict(service.update(ADMIN_A, ADMIN_A, { active: false }));
      expect(repo.users[0]!.active).toBe(true);
    });

    it('an admin cannot delete their own account', async () => {
      await conflict(service.remove(ADMIN_A, ADMIN_A));
      expect(repo.users).toHaveLength(3);
      expect(entries).toHaveLength(0);
    });

    it('an admin can still change their own name, email and password', async () => {
      const view = await service.update(ADMIN_A, ADMIN_A, {
        name: 'New',
        email: 'NEW@Example.com',
        password: 'a-very-long-password',
        role: 'admin',
        active: true,
      });
      expect(view).toMatchObject({ name: 'New', email: 'new@example.com' });
    });
  });

  describe('the last active admin', () => {
    it('demoting the other admin is fine while one more active admin remains', async () => {
      await service.update(ADMIN_A, ADMIN_B, { role: 'user' });
      expect(repo.users.find((u) => u.id === ADMIN_B)!.role).toBe('user');
    });

    it('409 rather than demote the last active admin', async () => {
      repo.users = [row(ADMIN_A, 'admin'), row(USER_C, 'user')];
      // An actor that is not the target and not an active admin any more (stale token).
      await conflict(service.update(USER_C, ADMIN_A, { role: 'user' }));
      expect(repo.users[0]!.role).toBe('admin');
    });

    it('an inactive admin does not count as an active admin', async () => {
      repo.users.find((u) => u.id === ADMIN_B)!.active = false;
      await conflict(service.update(USER_C, ADMIN_A, { active: false }));
      await conflict(service.remove(USER_C, ADMIN_A));
      expect(repo.users.find((u) => u.id === ADMIN_A)!.active).toBe(true);
    });

    it('deleting an inactive admin is allowed even if it is the only other admin row', async () => {
      repo.users = [
        row(ADMIN_A, 'admin'),
        row(ADMIN_B, 'admin', { active: false }),
      ];
      await service.remove(ADMIN_A, ADMIN_B);
      expect(repo.users.map((u) => u.id)).toEqual([ADMIN_A]);
    });

    it('409 rather than delete the last active admin', async () => {
      repo.users = [row(ADMIN_A, 'admin'), row(USER_C, 'user')];
      await conflict(service.remove(USER_C, ADMIN_A));
      expect(repo.users).toHaveLength(2);
    });

    it('locks the admin rows and the target, in id order, before deciding', async () => {
      await service.update(ADMIN_A, USER_C, { name: 'Renamed' });
      await service.remove(ADMIN_A, USER_C);
      expect(repo.locks).toEqual([
        [ADMIN_A, ADMIN_B, USER_C],
        [ADMIN_A, ADMIN_B, USER_C],
      ]);
    });

    it('two concurrent mutual demotions: one succeeds, the other is 409, one admin is left', async () => {
      repo.users = [row(ADMIN_A, 'admin'), row(ADMIN_B, 'admin')];
      const results = await Promise.allSettled([
        service.update(ADMIN_A, ADMIN_B, { role: 'user' }),
        service.update(ADMIN_B, ADMIN_A, { role: 'user' }),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([
        'fulfilled',
        'rejected',
      ]);
      const failed = results.find((r) => r.status === 'rejected');
      expect((failed as PromiseRejectedResult).reason).toBeInstanceOf(
        ConflictException,
      );
      expect(repo.users.filter((u) => u.role === 'admin')).toHaveLength(1);
    });
  });

  describe('updates', () => {
    it('deactivating revokes all the refresh tokens of that user only', async () => {
      await service.update(ADMIN_A, USER_C, { active: false });
      expect(repo.tokens.filter((t) => t.revoked).map((t) => t.userId)).toEqual(
        [USER_C],
      );
    });

    it('changing the password revokes the refresh tokens and stores an argon2id hash', async () => {
      await service.update(ADMIN_A, USER_C, { password: 'brand-new-password' });
      expect(repo.tokens.find((t) => t.userId === USER_C)!.revoked).toBe(true);
      const stored = repo.users.find((u) => u.id === USER_C)!.passwordHash;
      expect(stored).toMatch(/^\$argon2id\$/);
      expect(await argon2.verify(stored, 'brand-new-password')).toBe(true);
    });

    it('a plain rename does not revoke tokens', async () => {
      await service.update(ADMIN_A, USER_C, { name: '  Padded  ' });
      expect(repo.tokens.some((t) => t.revoked)).toBe(false);
      expect(repo.users.find((u) => u.id === USER_C)!.name).toBe('Padded');
    });

    it('409 on an email used by another user, ignoring case; the own email is fine', async () => {
      const other = repo.users[1]!.email.toUpperCase();
      await conflict(service.update(ADMIN_A, USER_C, { email: other }));
      const own = repo.users.find((u) => u.id === USER_C)!.email;
      await service.update(ADMIN_A, USER_C, { email: own.toUpperCase() });
    });

    it('404 for an unknown user, on update and on delete', async () => {
      await expect(
        service.update(ADMIN_A, MISSING, { name: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.remove(ADMIN_A, MISSING)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('maps a unique violation raised by the database to 409', async () => {
      repo.failInsertWith = Object.assign(new Error('dup'), { code: 'P2002' });
      await conflict(
        service.create(ADMIN_A, {
          email: 'new@example.com',
          name: 'N',
          password: 'a-very-long-password',
        }),
      );
    });
  });

  describe('create', () => {
    it('lowercases the email, trims the name, defaults the role and never returns the hash', async () => {
      const view = await service.create(ADMIN_A, {
        email: 'Ana@Example.COM',
        name: '  Ana  ',
        password: 'a-very-long-password',
      });
      expect(view).toMatchObject({
        email: 'ana@example.com',
        name: 'Ana',
        role: 'user',
        active: true,
      });
      expect(JSON.stringify(view)).not.toMatch(/hash|password/i);
    });

    it('409 on a duplicate email ignoring case', async () => {
      await conflict(
        service.create(ADMIN_A, {
          email: repo.users[0]!.email.toUpperCase(),
          name: 'N',
          password: 'a-very-long-password',
        }),
      );
    });
  });

  describe('audit', () => {
    it('create, update and delete are audited with the actor, and no password appears', async () => {
      const created = await service.create(ADMIN_A, {
        email: 'ana@example.com',
        name: 'Ana',
        password: 'a-very-long-password',
        role: 'user',
      });
      await service.update(ADMIN_A, created.id, {
        name: 'Ana 2',
        password: 'another-long-password',
      });
      await service.remove(ADMIN_A, created.id);
      expect(entries.map((e) => e.action)).toEqual([
        'create',
        'update',
        'delete',
      ]);
      expect(entries.every((e) => e.actorId === ADMIN_A)).toBe(true);
      expect(entries.every((e) => e.entityType === 'user')).toBe(true);
      expect(entries.every((e) => e.entityId === created.id)).toBe(true);
      const update = entries[1]!.changes as {
        before: Record<string, unknown>;
        after: Record<string, unknown>;
      };
      expect(update.before['name']).toBe('Ana');
      expect(update.after['name']).toBe('Ana 2');
      expect(JSON.stringify(entries)).not.toMatch(
        /password|argon2|long-password/i,
      );
    });

    it('a refused write is not audited', async () => {
      await conflict(service.update(ADMIN_A, ADMIN_A, { role: 'user' }));
      await conflict(service.remove(ADMIN_A, ADMIN_A));
      expect(entries).toHaveLength(0);
    });

    it('an audit failure rolls the write back', async () => {
      const failing = new UserService(
        repo as unknown as UserRepository,
        {
          recordUpdate: () => Promise.reject(new Error('audit down')),
        } as unknown as AuditService,
      );
      await expect(
        failing.update(ADMIN_A, USER_C, { name: 'Changed' }),
      ).rejects.toThrow('audit down');
      expect(repo.users.find((u) => u.id === USER_C)!.name).toBe('User 33');
    });
  });

  describe('own profile', () => {
    beforeEach(async () => {
      repo.users.find((u) => u.id === USER_C)!.passwordHash =
        await hashPassword('current-password-1');
    });

    it('updates the name and audits it with the user as actor', async () => {
      const view = await service.updateMe(USER_C, { name: ' Nuevo ' });
      expect(view.name).toBe('Nuevo');
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({ actorId: USER_C, action: 'update' });
    });

    it('changes the password when the current one is right', async () => {
      await service.updateMe(USER_C, {
        current_password: 'current-password-1',
        new_password: 'next-password-12345',
      });
      const stored = repo.users.find((u) => u.id === USER_C)!.passwordHash;
      expect(await argon2.verify(stored, 'next-password-12345')).toBe(true);
      expect(JSON.stringify(entries)).not.toMatch(/password|argon2/i);
    });

    it('changing the own password revokes that user refresh tokens only; a rename does not', async () => {
      await service.updateMe(USER_C, { name: 'Just a rename' });
      expect(repo.tokens.some((t) => t.revoked)).toBe(false);
      await service.updateMe(USER_C, {
        current_password: 'current-password-1',
        new_password: 'next-password-12345',
      });
      expect(repo.tokens.filter((t) => t.revoked).map((t) => t.userId)).toEqual(
        [USER_C],
      );
    });

    it('a wrong current_password revokes nothing', async () => {
      await service
        .updateMe(USER_C, {
          current_password: 'wrong-password-00',
          new_password: 'next-password-12345',
        })
        .catch(() => undefined);
      expect(repo.tokens.some((t) => t.revoked)).toBe(false);
    });

    it('a wrong current_password is 422 on current_password with invalid_value', async () => {
      const error = await service
        .updateMe(USER_C, {
          current_password: 'wrong-password-00',
          new_password: 'next-password-12345',
        })
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ValidationException);
      expect((error as ValidationException).errors).toEqual([
        expect.objectContaining({
          field: 'current_password',
          code: 'invalid_value',
        }),
      ]);
      expect(entries).toHaveLength(0);
    });

    it.each([
      [{ current_password: 'current-password-1' }, 'new_password'],
      [{ new_password: 'next-password-12345' }, 'current_password'],
    ])('%j alone is 422 required on %s', async (dto, field) => {
      const error = await service
        .updateMe(USER_C, dto)
        .catch((e: unknown) => e);
      expect((error as ValidationException).errors).toEqual([
        expect.objectContaining({ field, code: 'required' }),
      ]);
    });

    it('a deleted user is 401 on read and update', async () => {
      await expect(service.me(MISSING)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      await expect(
        service.updateMe(MISSING, { name: 'x' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });
});
