import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../common/prisma.service.js';
import { containsPattern } from '../common/pagination.js';

export interface UserRow {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserPatch {
  email?: string;
  name?: string;
  role?: string;
  active?: boolean;
  passwordHash?: string;
}

export interface NewUser {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: string;
}

export interface UserFilters {
  role?: string;
  active?: boolean;
  q?: string;
}

/** Operations that run inside one database transaction. */
export interface UserTx {
  /** The transaction itself, handed to the audit trail so the entry commits with the write. */
  client: Prisma.TransactionClient;
  /**
   * Locks (`FOR NO KEY UPDATE`) every admin row plus the row `id`, always in id order so two transactions
   * cannot deadlock, and returns them. Concurrent changes to the admin set queue here.
   */
  lockAdminsAnd(id: string): Promise<UserRow[]>;
  /** Locks one user row the same way. */
  lockUser(id: string): Promise<UserRow | null>;
  /** True when another user (not `exceptId`) has this email, ignoring case. */
  emailTaken(email: string, exceptId?: string): Promise<boolean>;
  insert(user: NewUser): Promise<UserRow>;
  update(id: string, patch: UserPatch, at: Date): Promise<UserRow>;
  remove(id: string): Promise<void>;
  revokeRefreshTokens(userId: string, at: Date): Promise<void>;
}

interface RawUser {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  role: string;
  active: boolean;
  created_at: Date;
  updated_at: Date;
}

function fromRaw(row: RawUser): UserRow {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    passwordHash: row.password_hash,
    role: row.role,
    active: row.active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const COLUMNS = Prisma.raw(
  'id, email, name, password_hash, role, active, created_at, updated_at',
);

class PrismaUserTx implements UserTx {
  constructor(readonly client: Prisma.TransactionClient) {}

  async lockAdminsAnd(id: string): Promise<UserRow[]> {
    const rows = await this.client.$queryRaw<RawUser[]>`
      SELECT ${COLUMNS} FROM users
      WHERE role = 'admin' OR id = ${id}::uuid
      ORDER BY id FOR NO KEY UPDATE`;
    return rows.map(fromRaw);
  }

  async lockUser(id: string): Promise<UserRow | null> {
    const rows = await this.client.$queryRaw<RawUser[]>`
      SELECT ${COLUMNS} FROM users WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
    return rows[0] ? fromRaw(rows[0]) : null;
  }

  async emailTaken(email: string, exceptId?: string): Promise<boolean> {
    const found = await this.client.user.findFirst({
      where: {
        email: { equals: email, mode: 'insensitive' },
        ...(exceptId && { id: { not: exceptId } }),
      },
      select: { id: true },
    });
    return found !== null;
  }

  insert(user: NewUser): Promise<UserRow> {
    return this.client.user.create({ data: user });
  }

  update(id: string, patch: UserPatch, at: Date): Promise<UserRow> {
    return this.client.user.update({
      where: { id },
      data: { ...patch, updatedAt: at },
    });
  }

  async remove(id: string): Promise<void> {
    // Refresh tokens and jobs go with the row (ON DELETE CASCADE); audit entries keep the actor id.
    await this.client.user.delete({ where: { id } });
  }

  async revokeRefreshTokens(userId: string, at: Date): Promise<void> {
    await this.client.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: at },
    });
  }
}

const SORT_COLUMNS: Record<string, string> = {
  email: 'email',
  name: 'name',
  created_at: 'created_at',
};

/** Data access of the user feature. */
@Injectable()
export class UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<UserRow | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  /** Runs `work` in a transaction: it commits when `work` returns and rolls back when it throws. */
  transaction<T>(work: (tx: UserTx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((db) => work(new PrismaUserTx(db)));
  }

  async list(input: {
    filters: UserFilters;
    sortField: string;
    direction: 'asc' | 'desc';
    offset: number;
    limit: number;
  }): Promise<{ rows: UserRow[]; total: number }> {
    const { filters, sortField, direction, offset, limit } = input;
    const role = filters.role ?? null;
    const active = filters.active ?? null;
    const pattern = filters.q === undefined ? null : containsPattern(filters.q);
    // The column and direction come from fixed maps, never from the request text.
    const column = Prisma.raw(SORT_COLUMNS[sortField] ?? 'created_at');
    const order = Prisma.raw(direction === 'desc' ? 'DESC' : 'ASC');
    const where = Prisma.sql`
      WHERE (${role}::text IS NULL OR role = ${role})
        AND (${active}::boolean IS NULL OR active = ${active})
        AND (${pattern}::text IS NULL
             OR email ILIKE ${pattern} ESCAPE '\\'
             OR name ILIKE ${pattern} ESCAPE '\\')`;
    const [rows, counted] = await Promise.all([
      this.prisma.$queryRaw<RawUser[]>`
        SELECT ${COLUMNS} FROM users ${where}
        ORDER BY ${column} ${order}, id ASC
        OFFSET ${offset} LIMIT ${limit}`,
      this.prisma.$queryRaw<{ n: bigint }[]>`
        SELECT count(*) AS n FROM users ${where}`,
    ]);
    return { rows: rows.map(fromRaw), total: Number(counted[0]?.n ?? 0) };
  }
}
