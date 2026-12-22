import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../common/prisma.service.js';
import type { CsvProduct } from './csv.js';
import { ExportRepository } from './export.repository.js';
import {
  PAGE_SIZE,
  STALE_AFTER_MS,
  STALE_ERROR,
  ExportWorker,
} from './export.worker.js';

const product = (n: number): CsvProduct => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  sku: `SKU-${n}`,
  name: `Product ${n}`,
  description: null,
  priceCents: n,
  categoryId: '5a1c7e92-0b3d-4f6a-8e21-9c4d7b3a6f10',
  stock: 1,
  active: true,
  createdAt: new Date('2026-12-21T15:04:05Z'),
  updatedAt: new Date('2026-12-21T15:04:05Z'),
});

describe('export worker', () => {
  const repository = {
    failStale: vi.fn(),
    claimNext: vi.fn(),
    productsPage: vi.fn(),
    finish: vi.fn(),
    fail: vi.fn(),
  };
  const worker = () =>
    new ExportWorker(repository as unknown as ExportRepository);
  const claimed = (id: string) => ({ id, categoryId: null, active: null });

  beforeEach(() => {
    vi.resetAllMocks();
    repository.failStale.mockResolvedValue(0);
  });

  it('fails stale running jobs before claiming, using the stale threshold', async () => {
    const now = new Date('2026-12-22T10:00:00Z');
    repository.claimNext.mockResolvedValue(null);
    await worker().tick(now);
    expect(repository.failStale).toHaveBeenCalledWith(
      new Date(now.getTime() - STALE_AFTER_MS),
      STALE_ERROR,
    );
    expect(repository.failStale.mock.invocationCallOrder[0]).toBeLessThan(
      repository.claimNext.mock.invocationCallOrder[0]!,
    );
  });

  it('finishes every job left pending, one after another, and stops when none is left', async () => {
    repository.claimNext
      .mockResolvedValueOnce(claimed('a'))
      .mockResolvedValueOnce(claimed('b'))
      .mockResolvedValueOnce(null);
    repository.productsPage.mockResolvedValue({ rows: [], next: null });
    await worker().onApplicationBootstrap();
    expect(repository.finish.mock.calls.map(([id]) => id)).toEqual(['a', 'b']);
    expect(repository.finish).toHaveBeenCalledWith(
      'a',
      'id,sku,name,description,price_cents,category_id,stock,active,created_at,updated_at\r\n',
    );
  });

  it('pages by the key of the last row, never by offset, until a short page', async () => {
    const full = Array.from({ length: PAGE_SIZE }, (_, i) => product(i + 1));
    const cursor = { createdAt: '2026-12-21 15:04:05+00', id: full.at(-1)!.id };
    repository.claimNext
      .mockResolvedValueOnce({ id: 'j', categoryId: 'c', active: false })
      .mockResolvedValueOnce(null);
    repository.productsPage
      .mockResolvedValueOnce({ rows: full, next: cursor })
      .mockResolvedValueOnce({
        rows: [product(PAGE_SIZE + 1)],
        next: { createdAt: 'x', id: 'y' },
      });
    await worker().tick();
    const filters = { categoryId: 'c', active: false };
    expect(repository.productsPage).toHaveBeenNthCalledWith(
      1,
      filters,
      null,
      PAGE_SIZE,
    );
    expect(repository.productsPage).toHaveBeenNthCalledWith(
      2,
      filters,
      cursor,
      PAGE_SIZE,
    );
    expect(repository.productsPage).toHaveBeenCalledTimes(2);
    const csv = repository.finish.mock.calls[0]![1] as string;
    expect(csv.split('\r\n')).toHaveLength(PAGE_SIZE + 3);
  });

  it('marks the job failed when building the export throws, and keeps going', async () => {
    repository.claimNext
      .mockResolvedValueOnce(claimed('a'))
      .mockResolvedValueOnce(claimed('b'))
      .mockResolvedValueOnce(null);
    repository.productsPage
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ rows: [], next: null });
    await worker().tick();
    expect(repository.fail).toHaveBeenCalledWith('a', 'boom');
    expect(repository.finish).toHaveBeenCalledWith('b', expect.any(String));
  });

  it('does not throw when the database is down and runs again on the next tick', async () => {
    repository.failStale.mockRejectedValueOnce(new Error('down'));
    const w = worker();
    await expect(w.tick()).resolves.toBeUndefined();
    repository.claimNext.mockResolvedValue(null);
    await w.tick();
    expect(repository.claimNext).toHaveBeenCalledTimes(1);
  });
});

describe('ExportRepository SQL', () => {
  function capture() {
    const sql: string[] = [];
    const record = (strings: TemplateStringsArray, ...values: unknown[]) => {
      sql.push(Prisma.sql(strings, ...values).sql);
      return Promise.resolve([]);
    };
    const prisma = {
      $queryRaw: record,
      $executeRaw: (
        first: TemplateStringsArray | Prisma.Sql,
        ...values: unknown[]
      ) => {
        sql.push('sql' in first ? first.sql : Prisma.sql(first, ...values).sql);
        return Promise.resolve(0);
      },
    } as unknown as PrismaService;
    return { repository: new ExportRepository(prisma), sql };
  }

  it('claims with FOR UPDATE SKIP LOCKED', async () => {
    const { repository, sql } = capture();
    await repository.claimNext();
    expect(sql[0]).toContain('FOR UPDATE SKIP LOCKED');
    expect(sql[0]).toContain("status = 'pending'");
  });

  it('pages products by (created_at, id) and has no OFFSET', async () => {
    const { repository, sql } = capture();
    await repository.productsPage(
      { categoryId: null, active: null },
      { createdAt: '2026-12-21 15:04:05+00', id: 'x' },
      10,
    );
    expect(sql[0]).toContain('(created_at, id) > (');
    expect(sql[0]).toContain('ORDER BY created_at ASC, id ASC');
    expect(sql[0]).not.toMatch(/OFFSET/i);
  });

  it('keeps the microseconds of created_at in the cursor and sends it back unchanged', async () => {
    const rows = [
      {
        id: '00000000-0000-4000-8000-000000000001',
        sku: 'A',
        name: 'A',
        description: null,
        price_cents: 1,
        category_id: '5a1c7e92-0b3d-4f6a-8e21-9c4d7b3a6f10',
        stock: 1,
        active: true,
        created_at: new Date('2026-12-21T15:04:05.123Z'),
        updated_at: new Date('2026-12-21T15:04:05.123Z'),
        cursor_at: '2026-12-21T15:04:05.123456Z',
      },
    ];
    const values: unknown[][] = [];
    const sql: string[] = [];
    const prisma = {
      $queryRaw: (strings: TemplateStringsArray, ...v: unknown[]) => {
        sql.push(Prisma.sql(strings, ...v).sql);
        values.push(v);
        return Promise.resolve(rows);
      },
    } as unknown as PrismaService;
    const repository = new ExportRepository(prisma);
    const first = await repository.productsPage(
      { categoryId: null, active: null },
      null,
      1,
    );
    expect(first.next).toEqual({
      createdAt: '2026-12-21T15:04:05.123456Z',
      id: rows[0]!.id,
    });
    expect(sql[0]).toContain('.US');
    await repository.productsPage(
      { categoryId: null, active: null },
      first.next,
      1,
    );
    expect(values[1]).toContain('2026-12-21T15:04:05.123456Z');
    expect(values[1]!.some((v) => v instanceof Date)).toBe(false);
  });

  it('fails stale jobs only among running ones, and finish/fail only touch running jobs', async () => {
    const { repository, sql } = capture();
    await repository.failStale(new Date(), 'e');
    await repository.finish('00000000-0000-4000-8000-000000000001', 'csv');
    await repository.fail('00000000-0000-4000-8000-000000000001', 'e');
    expect(sql[0]).toContain("status = 'running' AND started_at <");
    expect(sql[1]).toContain("AND status = 'running'");
    expect(sql[2]).toContain("AND status = 'running'");
  });
});
