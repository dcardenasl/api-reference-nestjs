import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { IS_PUBLIC } from './public.decorator.js';

export interface AuthUser {
  id: string;
  role: string;
}

export type AuthenticatedRequest = Request & { user?: AuthUser };

/** Global guard: every route needs a valid access token unless it is marked `@Public()`. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const match = /^Bearer (\S+)$/i.exec(request.headers.authorization ?? '');
    if (!match) throw new UnauthorizedException('Authentication required.');
    try {
      const claims = await this.jwt.verifyAsync<{
        sub?: unknown;
        role?: unknown;
      }>(match[1]!, { algorithms: ['HS256'] });
      if (typeof claims.sub !== 'string' || typeof claims.role !== 'string') {
        throw new Error('missing claims');
      }
      request.user = { id: claims.sub, role: claims.role };
    } catch {
      throw new UnauthorizedException('Invalid or expired token.');
    }
    return true;
  }
}
