import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../common/prisma.service.js';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  role: string;
  active: boolean;
}

export interface TokenRecord {
  id: string;
  userId: string;
  familyId: string;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface NewToken {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
}

/** Operations that run inside one database transaction. */
export interface AuthTx {
  /** Reads the token row and locks it (`FOR UPDATE`) until the transaction ends. */
  lockRefreshToken(tokenHash: string): Promise<TokenRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  revokeToken(id: string, at: Date): Promise<void>;
  revokeFamily(familyId: string, at: Date): Promise<void>;
  insertRefreshToken(token: NewToken): Promise<void>;
}

interface TokenRow {
  id: string;
  user_id: string;
  family_id: string;
  expires_at: Date;
  revoked_at: Date | null;
}

function toTokenRecord(row: TokenRow): TokenRecord {
  return {
    id: row.id,
    userId: row.user_id,
    familyId: row.family_id,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
  };
}

class PrismaAuthTx implements AuthTx {
  constructor(private readonly db: Prisma.TransactionClient) {}

  async lockRefreshToken(tokenHash: string): Promise<TokenRecord | null> {
    const rows = await this.db.$queryRaw<TokenRow[]>`
      SELECT id, user_id, family_id, expires_at, revoked_at
      FROM refresh_tokens WHERE token_hash = ${tokenHash} FOR UPDATE`;
    const row = rows[0];
    return row ? toTokenRecord(row) : null;
  }

  findUserById(id: string): Promise<UserRecord | null> {
    return this.db.user.findUnique({ where: { id } });
  }

  async revokeToken(id: string, at: Date): Promise<void> {
    await this.db.refreshToken.update({
      where: { id },
      data: { revokedAt: at },
    });
  }

  async revokeFamily(familyId: string, at: Date): Promise<void> {
    await this.db.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: at },
    });
  }

  async insertRefreshToken(token: NewToken): Promise<void> {
    await this.db.refreshToken.create({ data: token });
  }
}

/** Data access of the auth feature. */
@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Emails are stored in lower case, but the comparison ignores case anyway (A.6). */
  findUserByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });
  }

  countUsers(): Promise<number> {
    return this.prisma.user.count();
  }

  async createUser(user: {
    id: string;
    email: string;
    name: string;
    passwordHash: string;
    role: string;
  }): Promise<void> {
    await this.prisma.user.create({ data: user });
  }

  async insertRefreshToken(token: NewToken): Promise<void> {
    await this.prisma.refreshToken.create({ data: token });
  }

  findRefreshToken(tokenHash: string): Promise<TokenRecord | null> {
    return this.prisma.refreshToken.findUnique({ where: { tokenHash } });
  }

  async revokeFamily(familyId: string, at: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: at },
    });
  }

  /** Runs `work` in a transaction: it commits when `work` returns and rolls back when it throws. */
  transaction<T>(work: (tx: AuthTx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((db) => work(new PrismaAuthTx(db)));
  }
}
