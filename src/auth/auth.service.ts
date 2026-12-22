import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { SETTINGS, type Settings } from '../common/settings.js';
import { AuthRepository } from './auth.repository.js';

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: 'Bearer';
  expires_in: number;
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id });
}

/** Same body for every failure, so the response never says which part was wrong (A.2). */
const invalid = (): UnauthorizedException =>
  new UnauthorizedException('Invalid credentials.');

type RefreshOutcome =
  | { kind: 'ok'; userId: string; role: string; refreshToken: string }
  | { kind: 'rejected' };

@Injectable()
export class AuthService {
  // Verified against when the email is unknown, so an unknown email costs the same as a wrong password.
  private dummyHash?: Promise<string>;

  constructor(
    private readonly repository: AuthRepository,
    private readonly jwt: JwtService,
    @Inject(SETTINGS) private readonly settings: Settings,
  ) {}

  async login(email: string, password: string): Promise<TokenPair> {
    const user = await this.repository.findUserByEmail(email);
    const hash = user?.passwordHash ?? (await this.getDummyHash());
    const matches = await argon2.verify(hash, password).catch(() => false);
    if (!user || !matches || !user.active) throw invalid();
    const refreshToken = this.newRefreshToken();
    await this.repository.insertRefreshToken(
      this.tokenRow(user.id, randomUUID(), refreshToken),
    );
    return this.pair(user.id, user.role, refreshToken);
  }

  async refresh(presented: string): Promise<TokenPair> {
    const now = new Date();
    const hash = sha256Hex(presented);
    // The transaction returns the outcome instead of throwing, so a reuse revocation is committed
    // and the 401 is raised only after the commit.
    const outcome = await this.repository.transaction<RefreshOutcome>(
      async (tx) => {
        const token = await tx.lockRefreshToken(hash);
        if (!token) return { kind: 'rejected' };
        if (token.revokedAt !== null) {
          await tx.revokeFamily(token.familyId, now);
          return { kind: 'rejected' };
        }
        if (token.expiresAt <= now) return { kind: 'rejected' };
        const user = await tx.findUserById(token.userId);
        if (!user || !user.active) {
          await tx.revokeFamily(token.familyId, now);
          return { kind: 'rejected' };
        }
        const next = this.newRefreshToken();
        await tx.revokeToken(token.id, now);
        await tx.insertRefreshToken(
          this.tokenRow(user.id, token.familyId, next),
        );
        return {
          kind: 'ok',
          userId: user.id,
          role: user.role,
          refreshToken: next,
        };
      },
    );
    if (outcome.kind === 'rejected') throw invalid();
    return this.pair(outcome.userId, outcome.role, outcome.refreshToken);
  }

  /** Revokes the family of the token. An unknown token is not an error (idempotent). */
  async logout(presented: string): Promise<void> {
    const token = await this.repository.findRefreshToken(sha256Hex(presented));
    if (token) await this.repository.revokeFamily(token.familyId, new Date());
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= hashPassword(randomBytes(16).toString('hex'));
    return this.dummyHash;
  }

  private newRefreshToken(): string {
    return randomBytes(32).toString('base64url');
  }

  /** Only the SHA-256 of the token is stored. */
  private tokenRow(userId: string, familyId: string, token: string) {
    return {
      id: randomUUID(),
      userId,
      familyId,
      tokenHash: sha256Hex(token),
      expiresAt: new Date(
        Date.now() + this.settings.refreshTokenTtlSeconds * 1000,
      ),
    };
  }

  private async pair(
    userId: string,
    role: string,
    refreshToken: string,
  ): Promise<TokenPair> {
    const expiresIn = this.settings.accessTokenTtlSeconds;
    const accessToken = await this.jwt.signAsync(
      { sub: userId, role },
      { expiresIn },
    );
    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'Bearer',
      expires_in: expiresIn,
    };
  }
}
