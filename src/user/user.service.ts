import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomUUID } from 'node:crypto';
import { AuditService, type Snapshot } from '../audit/audit.service.js';
import { hashPassword } from '../auth/auth.service.js';
import {
  buildPage,
  type Page,
  parseListQuery,
  type ListQuery,
} from '../common/pagination.js';
import { type FieldError, ValidationException } from '../common/problem.js';
import {
  type CreateUserDto,
  type UpdateCurrentUserDto,
  type UpdateUserDto,
  USER_ROLES,
} from './user.dto.js';
import {
  type UserFilters,
  type UserPatch,
  UserRepository,
  type UserRow,
} from './user.repository.js';

export const USERS_PATH = '/api/v1/users';

export interface UserView {
  id: string;
  email: string;
  name: string;
  role: string;
  active: boolean;
  created_at: string;
  updated_at: string;
}

/** The public shape of a user: the password hash never leaves the repository rows. */
export function toView(row: UserRow): UserView {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    active: row.active,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

const snapshot = (row: UserRow): Snapshot => ({ ...toView(row) });

function isUniqueViolation(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 'P2002' || code === '23505';
}

function otherActiveAdmin(rows: UserRow[], except: string): boolean {
  return rows.some((r) => r.id !== except && r.role === 'admin' && r.active);
}

@Injectable()
export class UserService {
  constructor(
    private readonly repository: UserRepository,
    private readonly audit: AuditService,
  ) {}

  async list(raw: Record<string, unknown>): Promise<Page<UserView>> {
    const query: ListQuery = parseListQuery(raw, {
      allowed: ['email', 'name', 'created_at'],
      default: '-created_at',
    });
    const filters = this.parseFilters(raw);
    if (query.q !== undefined) filters.q = query.q;
    const { rows, total } = await this.repository.list({
      filters,
      sortField: query.sort.field,
      direction: query.sort.direction,
      offset: query.offset,
      limit: query.perPage,
    });
    return buildPage({
      data: rows.map(toView),
      total,
      page: query.page,
      perPage: query.perPage,
      path: USERS_PATH,
      query: raw,
    });
  }

  async get(id: string): Promise<UserView> {
    const row = await this.repository.findById(id);
    if (!row) throw new NotFoundException('User not found.');
    return toView(row);
  }

  async create(actorId: string, dto: CreateUserDto): Promise<UserView> {
    const email = dto.email.toLowerCase();
    const passwordHash = await hashPassword(dto.password);
    try {
      const row = await this.repository.transaction(async (tx) => {
        if (await tx.emailTaken(email)) throw this.emailConflict();
        const created = await tx.insert({
          id: randomUUID(),
          email,
          name: dto.name.trim(),
          passwordHash,
          role: dto.role ?? 'user',
        });
        await this.audit.recordCreate(tx.client, {
          actorId,
          entityType: 'user',
          entityId: created.id,
          after: snapshot(created),
        });
        return created;
      });
      return toView(row);
    } catch (error) {
      // Two creates with the same email can both pass the check: the unique index decides.
      if (isUniqueViolation(error)) throw this.emailConflict();
      throw error;
    }
  }

  async update(
    actorId: string,
    id: string,
    dto: UpdateUserDto,
  ): Promise<UserView> {
    // Hashing is slow: it happens before the transaction so no row stays locked meanwhile.
    const passwordHash =
      dto.password === undefined ? undefined : await hashPassword(dto.password);
    try {
      const row = await this.repository.transaction(async (tx) => {
        const rows = await tx.lockAdminsAnd(id);
        const target = rows.find((r) => r.id === id);
        if (!target) throw new NotFoundException('User not found.');
        const losesAdmin =
          target.role === 'admin' &&
          target.active &&
          (dto.role === 'user' || dto.active === false);
        if (id === actorId && (dto.role === 'user' || dto.active === false)) {
          throw new ConflictException(
            'An admin cannot demote or deactivate their own account.',
          );
        }
        if (losesAdmin && !otherActiveAdmin(rows, id)) throw this.lastAdmin();
        const email = dto.email?.toLowerCase();
        if (
          email !== undefined &&
          email !== target.email &&
          (await tx.emailTaken(email, id))
        ) {
          throw this.emailConflict();
        }
        const patch: UserPatch = {
          ...(email !== undefined && { email }),
          ...(dto.name !== undefined && { name: dto.name.trim() }),
          ...(dto.role !== undefined && { role: dto.role }),
          ...(dto.active !== undefined && { active: dto.active }),
          ...(passwordHash !== undefined && { passwordHash }),
        };
        const now = new Date();
        const updated = await tx.update(id, patch, now);
        if (dto.active === false || passwordHash !== undefined) {
          await tx.revokeRefreshTokens(id, now);
        }
        await this.audit.recordUpdate(tx.client, {
          actorId,
          entityType: 'user',
          entityId: id,
          before: snapshot(target),
          after: snapshot(updated),
        });
        return updated;
      });
      return toView(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw this.emailConflict();
      throw error;
    }
  }

  async remove(actorId: string, id: string): Promise<void> {
    await this.repository.transaction(async (tx) => {
      const rows = await tx.lockAdminsAnd(id);
      const target = rows.find((r) => r.id === id);
      if (!target) throw new NotFoundException('User not found.');
      if (id === actorId) {
        throw new ConflictException(
          'An admin cannot delete their own account.',
        );
      }
      if (
        target.role === 'admin' &&
        target.active &&
        !otherActiveAdmin(rows, id)
      ) {
        throw this.lastAdmin();
      }
      await tx.revokeRefreshTokens(id, new Date());
      await tx.remove(id);
      await this.audit.recordDelete(tx.client, {
        actorId,
        entityType: 'user',
        entityId: id,
        before: snapshot(target),
      });
    });
  }

  async me(userId: string): Promise<UserView> {
    const row = await this.repository.findById(userId);
    // A token whose user was deleted meanwhile is no longer valid.
    if (!row) throw new UnauthorizedException('Invalid or expired token.');
    return toView(row);
  }

  async updateMe(userId: string, dto: UpdateCurrentUserDto): Promise<UserView> {
    const hasCurrent = dto.current_password !== undefined;
    const hasNew = dto.new_password !== undefined;
    if (hasCurrent !== hasNew) {
      const missing = hasCurrent ? 'new_password' : 'current_password';
      throw new ValidationException([
        {
          field: missing,
          code: 'required',
          message: `${missing} is required to change the password.`,
        },
      ]);
    }
    const newHash =
      dto.new_password === undefined
        ? undefined
        : await hashPassword(dto.new_password);
    const row = await this.repository.transaction(async (tx) => {
      const target = await tx.lockUser(userId);
      if (!target) throw new UnauthorizedException('Invalid or expired token.');
      if (dto.current_password !== undefined) {
        const matches = await argon2
          .verify(target.passwordHash, dto.current_password)
          .catch(() => false);
        if (!matches) {
          throw new ValidationException([
            {
              field: 'current_password',
              code: 'invalid_value',
              message: 'current_password is not correct.',
            },
          ]);
        }
      }
      const patch: UserPatch = {
        ...(dto.name !== undefined && { name: dto.name.trim() }),
        ...(newHash !== undefined && { passwordHash: newHash }),
      };
      const now = new Date();
      const updated = await tx.update(userId, patch, now);
      // A new password ends every existing session, as an admin password change does.
      if (newHash !== undefined) await tx.revokeRefreshTokens(userId, now);
      await this.audit.recordUpdate(tx.client, {
        actorId: userId,
        entityType: 'user',
        entityId: userId,
        before: snapshot(target),
        after: snapshot(updated),
      });
      return updated;
    });
    return toView(row);
  }

  private parseFilters(raw: Record<string, unknown>): UserFilters {
    const errors: FieldError[] = [];
    const filters: UserFilters = {};
    const role = raw['role'];
    if (role !== undefined && role !== '') {
      if (
        typeof role === 'string' &&
        (USER_ROLES as readonly string[]).includes(role)
      ) {
        filters.role = role;
      } else {
        errors.push({
          field: 'role',
          code: 'invalid_value',
          message: `role must be one of: ${USER_ROLES.join(', ')}.`,
        });
      }
    }
    const active = raw['active'];
    if (active !== undefined && active !== '') {
      if (active === 'true' || active === 'false') {
        filters.active = active === 'true';
      } else {
        errors.push({
          field: 'active',
          code: 'invalid_format',
          message: 'active must be true or false.',
        });
      }
    }
    if (errors.length > 0) throw new ValidationException(errors);
    return filters;
  }

  private emailConflict(): ConflictException {
    return new ConflictException('A user with this email already exists.');
  }

  private lastAdmin(): ConflictException {
    return new ConflictException('The last active admin cannot be removed.');
  }
}
