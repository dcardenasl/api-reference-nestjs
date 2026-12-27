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
import {
  type ErrorCode,
  type FieldError,
  ValidationException,
} from '../common/problem.js';
import { isPresent } from '../common/validation.js';
import type { CreateProductDto, UpdateProductDto } from './product.dto.js';
import {
  type ProductFilters,
  type ProductPatch,
  ProductRepository,
  type ProductRow,
} from './product.repository.js';

export const PRODUCTS_PATH = '/api/v1/products';

export interface ProductView {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  price_cents: number;
  category_id: string;
  stock: number;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export function toView(row: ProductRow): ProductView {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    description: row.description,
    price_cents: row.priceCents,
    category_id: row.categoryId,
    stock: row.stock,
    active: row.active,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

const snapshot = (row: ProductRow): Snapshot => ({ ...toView(row) });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const skuConflict = () =>
  new ConflictException('A product with this sku already exists.');
const unknownCategory = () =>
  new ValidationException([
    {
      field: 'category_id',
      code: 'unknown_reference',
      message: 'The category does not exist.',
    },
  ]);

function parseFilters(raw: Record<string, unknown>): ProductFilters {
  const errors: FieldError[] = [];
  const invalid = (field: string, code: ErrorCode, message: string) =>
    errors.push({ field, code, message });
  const single = (field: string): string | undefined => {
    const value = raw[field];
    if (value === undefined || value === '') return undefined;
    if (typeof value !== 'string') {
      invalid(field, 'invalid_format', `${field} must be one value.`);
      return undefined;
    }
    return value;
  };
  const cents = (field: string): number | undefined => {
    const value = single(field);
    if (value === undefined) return undefined;
    if (!/^-?\d+$/.test(value)) {
      invalid(field, 'invalid_format', `${field} must be an integer.`);
      return undefined;
    }
    const number = Number(value);
    if (!Number.isSafeInteger(number) || number < 0) {
      invalid(field, 'out_of_range', `${field} must be 0 or more.`);
      return undefined;
    }
    return number;
  };
  const categoryId = single('category_id');
  if (categoryId !== undefined && !UUID.test(categoryId)) {
    invalid('category_id', 'invalid_format', 'category_id must be a UUID.');
  }
  const activeText = single('active');
  if (
    activeText !== undefined &&
    activeText !== 'true' &&
    activeText !== 'false'
  ) {
    invalid('active', 'invalid_format', 'active must be true or false.');
  }
  const minPriceCents = cents('min_price_cents');
  const maxPriceCents = cents('max_price_cents');
  if (errors.length > 0) throw new ValidationException(errors);
  return {
    ...(categoryId !== undefined && { categoryId: categoryId.toLowerCase() }),
    ...(activeText !== undefined && { active: activeText === 'true' }),
    ...(minPriceCents !== undefined && { minPriceCents }),
    ...(maxPriceCents !== undefined && { maxPriceCents }),
  };
}

@Injectable()
export class ProductService {
  constructor(
    private readonly repository: ProductRepository,
    private readonly audit: AuditService,
  ) {}

  async list(raw: Record<string, unknown>): Promise<Page<ProductView>> {
    const query = parseListQuery(raw, {
      allowed: ['name', 'price_cents', 'created_at'],
      default: '-created_at',
    });
    const filters = parseFilters(raw);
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
      path: PRODUCTS_PATH,
      query: raw,
    });
  }

  async get(id: string): Promise<ProductView> {
    const row = await this.repository.findById(id);
    if (!row) throw new NotFoundException('Product not found.');
    return toView(row);
  }

  async create(actorId: string, dto: CreateProductDto): Promise<ProductView> {
    try {
      const row = await this.repository.transaction(async (tx) => {
        if (!(await tx.categoryExists(dto.category_id))) {
          throw unknownCategory();
        }
        if (await tx.skuTaken(dto.sku)) throw skuConflict();
        const created = await tx.insert({
          id: randomUUID(),
          sku: dto.sku,
          name: dto.name,
          description: dto.description ?? null,
          priceCents: dto.price_cents,
          categoryId: dto.category_id,
          stock: dto.stock ?? 0,
          active: dto.active ?? true,
        });
        await this.audit.recordCreate(tx.client, {
          actorId,
          entityType: 'product',
          entityId: created.id,
          after: snapshot(created),
        });
        return created;
      });
      return toView(row);
    } catch (error) {
      // Two creates with the same sku can both pass the check: the unique index decides.
      if (isUniqueViolation(error)) throw skuConflict();
      if (isForeignKeyViolation(error)) throw unknownCategory();
      throw error;
    }
  }

  async update(
    actorId: string,
    id: string,
    dto: UpdateProductDto,
  ): Promise<ProductView> {
    try {
      const row = await this.repository.transaction(async (tx) => {
        const target = await tx.lock(id);
        if (!target) throw new NotFoundException('Product not found.');
        if (
          dto.category_id !== undefined &&
          !(await tx.categoryExists(dto.category_id))
        ) {
          throw unknownCategory();
        }
        if (dto.sku !== undefined && (await tx.skuTaken(dto.sku, id))) {
          throw skuConflict();
        }
        const patch: ProductPatch = {
          ...(dto.sku !== undefined && { sku: dto.sku }),
          ...(dto.name !== undefined && { name: dto.name }),
          ...(isPresent(dto, 'description') && {
            description: dto.description ?? null,
          }),
          ...(dto.price_cents !== undefined && {
            priceCents: dto.price_cents,
          }),
          ...(dto.category_id !== undefined && {
            categoryId: dto.category_id,
          }),
          ...(dto.stock !== undefined && { stock: dto.stock }),
          ...(dto.active !== undefined && { active: dto.active }),
        };
        const updated = await tx.update(id, patch, new Date());
        await this.audit.recordUpdate(tx.client, {
          actorId,
          entityType: 'product',
          entityId: id,
          before: snapshot(target),
          after: snapshot(updated),
        });
        return updated;
      });
      return toView(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw skuConflict();
      if (isForeignKeyViolation(error)) throw unknownCategory();
      throw error;
    }
  }

  async remove(actorId: string, id: string): Promise<void> {
    await this.repository.transaction(async (tx) => {
      const target = await tx.lock(id);
      if (!target) throw new NotFoundException('Product not found.');
      await tx.remove(id);
      await this.audit.recordDelete(tx.client, {
        actorId,
        entityType: 'product',
        entityId: id,
        before: snapshot(target),
      });
    });
  }
}
