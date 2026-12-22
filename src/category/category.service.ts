import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuditService, type Snapshot } from '../audit/audit.service.js';
import {
  isForeignKeyViolation,
  isUniqueViolation,
} from '../common/db-errors.js';
import { buildPage, type Page, parseListQuery } from '../common/pagination.js';
import { isPresent } from '../common/validation.js';
import type { CreateCategoryDto, UpdateCategoryDto } from './category.dto.js';
import {
  type CategoryPatch,
  CategoryRepository,
  type CategoryRow,
} from './category.repository.js';

export const CATEGORIES_PATH = '/api/v1/categories';

export interface CategoryView {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export function toView(row: CategoryRow): CategoryView {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

const snapshot = (row: CategoryRow): Snapshot => ({ ...toView(row) });

const nameConflict = () =>
  new ConflictException('A category with this name already exists.');
const hasProducts = () =>
  new ConflictException('The category still has products.');

@Injectable()
export class CategoryService {
  constructor(
    private readonly repository: CategoryRepository,
    private readonly audit: AuditService,
  ) {}

  async list(raw: Record<string, unknown>): Promise<Page<CategoryView>> {
    const query = parseListQuery(raw, {
      allowed: ['name', 'created_at'],
      default: 'name',
    });
    const { rows, total } = await this.repository.list({
      ...(query.q !== undefined && { q: query.q }),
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
      path: CATEGORIES_PATH,
      query: raw,
    });
  }

  async get(id: string): Promise<CategoryView> {
    const row = await this.repository.findById(id);
    if (!row) throw new NotFoundException('Category not found.');
    return toView(row);
  }

  async create(actorId: string, dto: CreateCategoryDto): Promise<CategoryView> {
    try {
      const row = await this.repository.transaction(async (tx) => {
        if (await tx.nameTaken(dto.name)) throw nameConflict();
        const created = await tx.insert({
          id: randomUUID(),
          name: dto.name,
          description: dto.description ?? null,
        });
        await this.audit.recordCreate(tx.client, {
          actorId,
          entityType: 'category',
          entityId: created.id,
          after: snapshot(created),
        });
        return created;
      });
      return toView(row);
    } catch (error) {
      // Two creates with the same name can both pass the check: the unique index decides.
      if (isUniqueViolation(error)) throw nameConflict();
      throw error;
    }
  }

  async update(
    actorId: string,
    id: string,
    dto: UpdateCategoryDto,
  ): Promise<CategoryView> {
    try {
      const row = await this.repository.transaction(async (tx) => {
        const target = await tx.lock(id, 'edit');
        if (!target) throw new NotFoundException('Category not found.');
        if (dto.name !== undefined && (await tx.nameTaken(dto.name, id))) {
          throw nameConflict();
        }
        const patch: CategoryPatch = {
          ...(dto.name !== undefined && { name: dto.name }),
          ...(isPresent(dto, 'description') && {
            description: dto.description ?? null,
          }),
        };
        const updated = await tx.update(id, patch, new Date());
        await this.audit.recordUpdate(tx.client, {
          actorId,
          entityType: 'category',
          entityId: id,
          before: snapshot(target),
          after: snapshot(updated),
        });
        return updated;
      });
      return toView(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw nameConflict();
      throw error;
    }
  }

  async remove(actorId: string, id: string): Promise<void> {
    try {
      await this.repository.transaction(async (tx) => {
        const target = await tx.lock(id, 'delete');
        if (!target) throw new NotFoundException('Category not found.');
        if (await tx.hasProducts(id)) throw hasProducts();
        await tx.remove(id);
        await this.audit.recordDelete(tx.client, {
          actorId,
          entityType: 'category',
          entityId: id,
          before: snapshot(target),
        });
      });
    } catch (error) {
      // The foreign key (ON DELETE RESTRICT) is the last line of defence against a racing product insert.
      if (isForeignKeyViolation(error)) throw hasProducts();
      throw error;
    }
  }
}
