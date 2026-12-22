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
import type { Page } from '../common/pagination.js';
import { UuidParamPipe } from '../common/validation.js';
import { CreateCategoryDto, UpdateCategoryDto } from './category.dto.js';
import {
  CATEGORIES_PATH,
  CategoryService,
  type CategoryView,
} from './category.service.js';

/** The caller's id; the global guard has already rejected requests without a valid token. */
const actor = (req: AuthenticatedRequest): string => req.user!.id;

/** Any authenticated user (`user` or `admin`) may use every operation (A.1). */
@Controller('categories')
export class CategoryController {
  constructor(private readonly categories: CategoryService) {}

  @Get()
  listCategories(
    @Query() query: Record<string, unknown>,
  ): Promise<Page<CategoryView>> {
    return this.categories.list(query);
  }

  @Post()
  async createCategory(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateCategoryDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CategoryView> {
    const created = await this.categories.create(actor(req), body);
    res.status(201).location(`${CATEGORIES_PATH}/${created.id}`);
    return created;
  }

  @Get(':id')
  getCategory(@Param('id', UuidParamPipe) id: string): Promise<CategoryView> {
    return this.categories.get(id);
  }

  @Patch(':id')
  updateCategory(
    @Req() req: AuthenticatedRequest,
    @Param('id', UuidParamPipe) id: string,
    @Body() body: UpdateCategoryDto,
  ): Promise<CategoryView> {
    return this.categories.update(actor(req), id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async deleteCategory(
    @Req() req: AuthenticatedRequest,
    @Param('id', UuidParamPipe) id: string,
  ): Promise<void> {
    await this.categories.remove(actor(req), id);
  }
}
