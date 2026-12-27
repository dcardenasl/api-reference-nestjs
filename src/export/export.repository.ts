import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../common/prisma.service.js';
import type { CsvProduct } from './csv.js';

export interface JobRow {
  id: string;
  ownerId: string;
  type: string;
  status: string;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
  error: string | null;
  result: string | null;
}

export interface ClaimedJob {
  id: string;
  categoryId: string | null;
  active: boolean | null;
}

export interface ExportFilters {
  categoryId: string | null;
  active: boolean | null;
}

/** Position after the last row read: `created_at` as UTC text with microseconds (never a JS Date, which keeps only milliseconds) and the id. */
export interface Cursor {
  createdAt: string;
  id: string;
}

export interface ProductsPage {
  rows: CsvProduct[];
  next: Cursor | null;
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
  cursor_at: string;
}

/** Data access of the export feature. */
@Injectable()
export class ExportRepository {
  constructor(private readonly prisma: PrismaService) {}

  insert(input: {
    id: string;
    ownerId: string;
    categoryId: string | null;
    active: boolean | null;
  }): Promise<JobRow> {
    return this.prisma.job.create({
      data: {
        id: input.id,
        ownerId: input.ownerId,
        type: 'products_export',
        status: 'pending',
        filterCategoryId: input.categoryId,
        filterActive: input.active,
      },
    });
  }

  findById(id: string): Promise<JobRow | null> {
    return this.prisma.job.findUnique({ where: { id } });
  }

  /** Takes the oldest pending job. SKIP LOCKED lets several workers claim different jobs without waiting. */
  async claimNext(): Promise<ClaimedJob | null> {
    const rows = await this.prisma.$queryRaw<
      {
        id: string;
        filter_category_id: string | null;
        filter_active: boolean | null;
      }[]
    >`
      UPDATE jobs SET status = 'running', started_at = now()
      WHERE id = (
        SELECT id FROM jobs
        WHERE status = 'pending' AND type = 'products_export'
        ORDER BY created_at, id
        FOR UPDATE SKIP LOCKED
        LIMIT 1)
      RETURNING id, filter_category_id, filter_active`;
    const row = rows[0];
    return row
      ? {
          id: row.id,
          categoryId: row.filter_category_id,
          active: row.filter_active,
        }
      : null;
  }

  /** Fails the jobs left `running` since before `before` (their worker is gone). Returns how many. */
  failStale(before: Date, error: string): Promise<number> {
    return this.prisma.$executeRaw`
      UPDATE jobs SET status = 'failed', finished_at = now(), error = ${error}
      WHERE status = 'running' AND started_at < ${before}`;
  }

  /** Keyset page: rows after the cursor in (created_at, id) order, never an offset. */
  async productsPage(
    filters: ExportFilters,
    after: Cursor | null,
    limit: number,
  ): Promise<ProductsPage> {
    const afterAt = after?.createdAt ?? null;
    const afterId = after?.id ?? null;
    const rows = await this.prisma.$queryRaw<RawProduct[]>`
      SELECT id, sku, name, description, price_cents, category_id, stock, active, created_at, updated_at,
             to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at
      FROM products
      WHERE (${filters.categoryId}::uuid IS NULL OR category_id = ${filters.categoryId}::uuid)
        AND (${filters.active}::boolean IS NULL OR active = ${filters.active})
        AND (${afterAt}::timestamptz IS NULL
             OR (created_at, id) > (${afterAt}::timestamptz, ${afterId}::uuid))
      ORDER BY created_at ASC, id ASC
      LIMIT ${limit}`;
    const last = rows.at(-1);
    return {
      rows: rows.map((row) => ({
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
      })),
      next: last ? { createdAt: last.cursor_at, id: last.id } : null,
    };
  }

  /** Only a job still `running` can succeed or fail: a job already failed as stale is left as it is. */
  async finish(id: string, result: string): Promise<void> {
    await this.prisma.$executeRaw(
      Prisma.sql`UPDATE jobs SET status = 'succeeded', finished_at = now(), result = ${result}
                 WHERE id = ${id}::uuid AND status = 'running'`,
    );
  }

  async fail(id: string, error: string): Promise<void> {
    await this.prisma.$executeRaw(
      Prisma.sql`UPDATE jobs SET status = 'failed', finished_at = now(), error = ${error}
                 WHERE id = ${id}::uuid AND status = 'running'`,
    );
  }
}
