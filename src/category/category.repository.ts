import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../common/prisma.service.js';
import { containsPattern } from '../common/pagination.js';

export interface CategoryRow {
  id: string;
  name: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CategoryPatch {
  name?: string;
  description?: string | null;
}

/** Operations that run inside one database transaction. */
export interface CategoryTx {
  /** The transaction itself, handed to the audit trail so the entry commits with the write. */
  client: Prisma.TransactionClient;
  /**
   * Locks the row and returns it. `'delete'` takes the stronger lock, which conflicts with the key-share lock
   * that a product insert takes on its category, so a delete and a concurrent insert queue instead of racing.
   */
  lock(id: string, mode: 'edit' | 'delete'): Promise<CategoryRow | null>;
  /** True when another category (not `exceptId`) has this name, ignoring case. */
  nameTaken(name: string, exceptId?: string): Promise<boolean>;
  hasProducts(id: string): Promise<boolean>;
  insert(category: {
    id: string;
    name: string;
    description: string | null;
  }): Promise<CategoryRow>;
  update(id: string, patch: CategoryPatch, at: Date): Promise<CategoryRow>;
  remove(id: string): Promise<void>;
}

interface RawCategory {
  id: string;
  name: string;
  description: string | null;
  created_at: Date;
  updated_at: Date;
}

const fromRaw = (row: RawCategory): CategoryRow => ({
  id: row.id,
  name: row.name,
  description: row.description,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const COLUMNS = Prisma.raw('id, name, description, created_at, updated_at');

class PrismaCategoryTx implements CategoryTx {
  constructor(readonly client: Prisma.TransactionClient) {}

  async lock(id: string, mode: 'edit' | 'delete'): Promise<CategoryRow | null> {
    const strength = Prisma.raw(
      mode === 'delete' ? 'FOR UPDATE' : 'FOR NO KEY UPDATE',
    );
    const rows = await this.client.$queryRaw<RawCategory[]>`
      SELECT ${COLUMNS} FROM categories WHERE id = ${id}::uuid ${strength}`;
    return rows[0] ? fromRaw(rows[0]) : null;
  }

  async nameTaken(name: string, exceptId?: string): Promise<boolean> {
    // lower(name) is what the unique index covers; ILIKE would treat `_` and `%` as wildcards.
    const rows = await this.client.$queryRaw<{ id: string }[]>`
      SELECT id FROM categories
      WHERE lower(name) = lower(${name})
        AND (${exceptId ?? null}::uuid IS NULL OR id <> ${exceptId ?? null}::uuid)
      LIMIT 1`;
    return rows.length > 0;
  }

  async hasProducts(id: string): Promise<boolean> {
    const found = await this.client.product.findFirst({
      where: { categoryId: id },
      select: { id: true },
    });
    return found !== null;
  }

  insert(category: {
    id: string;
    name: string;
    description: string | null;
  }): Promise<CategoryRow> {
    return this.client.category.create({ data: category });
  }

  update(id: string, patch: CategoryPatch, at: Date): Promise<CategoryRow> {
    return this.client.category.update({
      where: { id },
      data: { ...patch, updatedAt: at },
    });
  }

  async remove(id: string): Promise<void> {
    await this.client.category.delete({ where: { id } });
  }
}

const SORT_COLUMNS: Record<string, string> = {
  name: 'name',
  created_at: 'created_at',
};

/** Data access of the category feature. */
@Injectable()
export class CategoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<CategoryRow | null> {
    return this.prisma.category.findUnique({ where: { id } });
  }

  /** Runs `work` in a transaction: it commits when `work` returns and rolls back when it throws. */
  transaction<T>(work: (tx: CategoryTx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((db) => work(new PrismaCategoryTx(db)));
  }

  async list(input: {
    q?: string;
    sortField: string;
    direction: 'asc' | 'desc';
    offset: number;
    limit: number;
  }): Promise<{ rows: CategoryRow[]; total: number }> {
    const { sortField, direction, offset, limit } = input;
    const pattern = input.q === undefined ? null : containsPattern(input.q);
    // The column and direction come from fixed maps, never from the request text.
    const column = Prisma.raw(SORT_COLUMNS[sortField] ?? 'name');
    const order = Prisma.raw(direction === 'desc' ? 'DESC' : 'ASC');
    const where = Prisma.sql`
      WHERE (${pattern}::text IS NULL
             OR name ILIKE ${pattern} ESCAPE '\\'
             OR description ILIKE ${pattern} ESCAPE '\\')`;
    const [rows, counted] = await Promise.all([
      this.prisma.$queryRaw<RawCategory[]>`
        SELECT ${COLUMNS} FROM categories ${where}
        ORDER BY ${column} ${order}, id ASC
        OFFSET ${offset} LIMIT ${limit}`,
      this.prisma.$queryRaw<{ n: bigint }[]>`
        SELECT count(*) AS n FROM categories ${where}`,
    ]);
    return { rows: rows.map(fromRaw), total: Number(counted[0]?.n ?? 0) };
  }
}
