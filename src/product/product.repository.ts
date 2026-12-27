import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../common/prisma.service.js';
import { containsPattern } from '../common/pagination.js';

export interface ProductRow {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  priceCents: number;
  categoryId: string;
  stock: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewProduct {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  priceCents: number;
  categoryId: string;
  stock: number;
  active: boolean;
}

export type ProductPatch = Partial<Omit<NewProduct, 'id'>>;

export interface ProductFilters {
  categoryId?: string;
  active?: boolean;
  minPriceCents?: number;
  maxPriceCents?: number;
  q?: string;
}

/** Operations that run inside one database transaction. */
export interface ProductTx {
  /** The transaction itself, handed to the audit trail so the entry commits with the write. */
  client: Prisma.TransactionClient;
  /** Locks the row (`FOR NO KEY UPDATE`) and returns it. */
  lock(id: string): Promise<ProductRow | null>;
  /** True when another product (not `exceptId`) has this sku, ignoring case. */
  skuTaken(sku: string, exceptId?: string): Promise<boolean>;
  /** Takes a key-share lock on the category, so it cannot be deleted before this transaction ends. */
  categoryExists(id: string): Promise<boolean>;
  insert(product: NewProduct): Promise<ProductRow>;
  update(id: string, patch: ProductPatch, at: Date): Promise<ProductRow>;
  remove(id: string): Promise<void>;
}

interface RawProduct {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  price_cents: bigint | number;
  category_id: string;
  stock: number;
  active: boolean;
  created_at: Date;
  updated_at: Date;
}

const fromRaw = (row: RawProduct): ProductRow => ({
  id: row.id,
  sku: row.sku,
  name: row.name,
  description: row.description,
  priceCents: Number(row.price_cents),
  categoryId: row.category_id,
  stock: row.stock,
  active: row.active,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const fromModel = (row: {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  priceCents: bigint;
  categoryId: string;
  stock: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}): ProductRow => ({ ...row, priceCents: Number(row.priceCents) });

const COLUMNS = Prisma.raw(
  'id, sku, name, description, price_cents, category_id, stock, active, created_at, updated_at',
);

class PrismaProductTx implements ProductTx {
  constructor(readonly client: Prisma.TransactionClient) {}

  async lock(id: string): Promise<ProductRow | null> {
    const rows = await this.client.$queryRaw<RawProduct[]>`
      SELECT ${COLUMNS} FROM products WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
    return rows[0] ? fromRaw(rows[0]) : null;
  }

  async skuTaken(sku: string, exceptId?: string): Promise<boolean> {
    // lower(sku) is what the unique index covers; ILIKE would treat `_` (allowed in a sku) as a wildcard.
    const rows = await this.client.$queryRaw<{ id: string }[]>`
      SELECT id FROM products
      WHERE lower(sku) = lower(${sku})
        AND (${exceptId ?? null}::uuid IS NULL OR id <> ${exceptId ?? null}::uuid)
      LIMIT 1`;
    return rows.length > 0;
  }

  async categoryExists(id: string): Promise<boolean> {
    const rows = await this.client.$queryRaw<{ id: string }[]>`
      SELECT id FROM categories WHERE id = ${id}::uuid FOR KEY SHARE`;
    return rows.length > 0;
  }

  async insert(product: NewProduct): Promise<ProductRow> {
    return fromModel(
      await this.client.product.create({
        data: { ...product, priceCents: BigInt(product.priceCents) },
      }),
    );
  }

  async update(id: string, patch: ProductPatch, at: Date): Promise<ProductRow> {
    const { priceCents, ...rest } = patch;
    return fromModel(
      await this.client.product.update({
        where: { id },
        data: {
          ...rest,
          ...(priceCents !== undefined && { priceCents: BigInt(priceCents) }),
          updatedAt: at,
        },
      }),
    );
  }

  async remove(id: string): Promise<void> {
    await this.client.product.delete({ where: { id } });
  }
}

const SORT_COLUMNS: Record<string, string> = {
  name: 'name',
  price_cents: 'price_cents',
  created_at: 'created_at',
};

/** Data access of the product feature. */
@Injectable()
export class ProductRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<ProductRow | null> {
    const row = await this.prisma.product.findUnique({ where: { id } });
    return row ? fromModel(row) : null;
  }

  /** Runs `work` in a transaction: it commits when `work` returns and rolls back when it throws. */
  transaction<T>(work: (tx: ProductTx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((db) => work(new PrismaProductTx(db)));
  }

  async list(input: {
    filters: ProductFilters;
    sortField: string;
    direction: 'asc' | 'desc';
    offset: number;
    limit: number;
  }): Promise<{ rows: ProductRow[]; total: number }> {
    const { filters, sortField, direction, offset, limit } = input;
    const categoryId = filters.categoryId ?? null;
    const active = filters.active ?? null;
    const min = filters.minPriceCents ?? null;
    const max = filters.maxPriceCents ?? null;
    const pattern = filters.q === undefined ? null : containsPattern(filters.q);
    // The column and direction come from fixed maps, never from the request text.
    const column = Prisma.raw(SORT_COLUMNS[sortField] ?? 'created_at');
    const order = Prisma.raw(direction === 'desc' ? 'DESC' : 'ASC');
    const where = Prisma.sql`
      WHERE (${categoryId}::uuid IS NULL OR category_id = ${categoryId}::uuid)
        AND (${active}::boolean IS NULL OR active = ${active})
        AND (${min}::bigint IS NULL OR price_cents >= ${min})
        AND (${max}::bigint IS NULL OR price_cents <= ${max})
        AND (${pattern}::text IS NULL
             OR name ILIKE ${pattern} ESCAPE '\\'
             OR sku ILIKE ${pattern} ESCAPE '\\'
             OR description ILIKE ${pattern} ESCAPE '\\')`;
    const [rows, counted] = await Promise.all([
      this.prisma.$queryRaw<RawProduct[]>`
        SELECT ${COLUMNS} FROM products ${where}
        ORDER BY ${column} ${order}, id ASC
        OFFSET ${offset} LIMIT ${limit}`,
      this.prisma.$queryRaw<{ n: bigint }[]>`
        SELECT count(*) AS n FROM products ${where}`,
    ]);
    return { rows: rows.map(fromRaw), total: Number(counted[0]?.n ?? 0) };
  }
}
