import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import type { Page } from '../common/pagination.js';
import { UuidParamPipe } from '../common/validation.js';
import {
  CreateUserDto,
  UpdateCurrentUserDto,
  UpdateUserDto,
} from './user.dto.js';
import { USERS_PATH, UserService, type UserView } from './user.service.js';

/** The caller's id; the global guard has already rejected requests without a valid token. */
const actor = (req: AuthenticatedRequest): string => req.user!.id;

@Controller('users')
export class UserController {
  constructor(private readonly users: UserService) {}

  // `me` is declared before `:id` so it is matched first (A.5).
  @Get('me')
  getCurrentUser(@Req() req: AuthenticatedRequest): Promise<UserView> {
    return this.users.me(actor(req));
  }

  @Patch('me')
  updateCurrentUser(
    @Req() req: AuthenticatedRequest,
    @Body() body: UpdateCurrentUserDto,
  ): Promise<UserView> {
    return this.users.updateMe(actor(req), body);
  }

  @Roles('admin')
  @Get()
  listUsers(@Query() query: Record<string, unknown>): Promise<Page<UserView>> {
    return this.users.list(query);
  }

  @Roles('admin')
  @Post()
  async createUser(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateUserDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<UserView> {
    const created = await this.users.create(actor(req), body);
    res.status(201).location(`${USERS_PATH}/${created.id}`);
    return created;
  }

  @Roles('admin')
  @Get(':id')
  getUser(@Param('id', UuidParamPipe) id: string): Promise<UserView> {
    return this.users.get(id);
  }

  @Roles('admin')
  @Patch(':id')
  updateUser(
    @Req() req: AuthenticatedRequest,
    @Param('id', UuidParamPipe) id: string,
    @Body() body: UpdateUserDto,
  ): Promise<UserView> {
    return this.users.update(actor(req), id, body);
  }

  @Roles('admin')
  @Delete(':id')
  @HttpCode(204)
  async deleteUser(
    @Req() req: AuthenticatedRequest,
    @Param('id', UuidParamPipe) id: string,
  ): Promise<void> {
    await this.users.remove(actor(req), id);
  }
}
