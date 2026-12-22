import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../common/prisma.service.js';
import { ProductRepository } from './product.repository.js';

/** Captures the SQL text that PostgreSQL would receive (placeholders for the values). */
function capture(): { prisma: PrismaService; sql: string[] } {
  const sql: string[] = [];
  const prisma = {
    $queryRaw: (strings: TemplateStringsArray, ...values: unknown[]) => {
      sql.push(Prisma.sql(strings, ...values).sql);
      return Promise.resolve([{ n: 0n }]);
    },
  } as unknown as PrismaService;
  return { prisma, sql };
}

describe('ProductRepository.list SQL', () => {
  it('escapes with a one-character literal, as ESCAPE requires', async () => {
    const { prisma, sql } = capture();
    await new ProductRepository(prisma).list({
      filters: { q: 'a_b' },
      sortField: 'name',
      direction: 'asc',
      offset: 0,
      limit: 20,
    });
    expect(sql).toHaveLength(2);
    for (const text of sql) {
      for (const column of ['name', 'sku', 'description']) {
        expect(text).toContain(`${column} ILIKE ? ESCAPE '\\'`);
      }
      expect(text).not.toContain("'\\\\'");
    }
  });
});
