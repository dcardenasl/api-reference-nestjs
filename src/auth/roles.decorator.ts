import { SetMetadata } from '@nestjs/common';

export const ROLES = 'roles';

/** Restricts a route (or controller) to the given roles; anyone else gets 403 (A.1). */
export const Roles = (...roles: string[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES, roles);
