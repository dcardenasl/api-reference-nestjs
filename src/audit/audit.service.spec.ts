import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { ValidationException } from '../common/problem.js';
import { AuditRepository } from './audit.repository.js';
import { AuditService } from './audit.service.js';

const ACTOR = '3f2b8c1e-6a4d-4e2b-9c1a-7d5e0f8a1b2c';
const ENTITY = '9d3e4b71-2c58-4a0f-b6e3-1f7a8c5d2e44';

function setup() {
  const create = vi.fn().mockResolvedValue(undefined);
  const tx = { auditEntry: { create } } as unknown as Prisma.TransactionClient;
  // The repository's own client must never be used to record: only the caller's transaction.
  const ownClient = { auditEntry: { create: vi.fn() } };
  const repository = new AuditRepository(ownClient as never);
  return {
    create,
    tx,
    ownClient,
    repository,
    service: new AuditService(repository),
  };
}

const written = (create: ReturnType<typeof vi.fn>) =>
  (create.mock.calls[0]![0] as { data: Record<string, unknown> }).data;

describe('AuditService record', () => {
  it('create has a null before and the whole resource after', async () => {
    const { service, create, tx, ownClient } = setup();
    await service.recordCreate(tx, {
      actorId: ACTOR,
      entityType: 'product',
      entityId: ENTITY,
      after: {
        sku: 'ABC-1',
        price_cents: 8990n,
        created_at: new Date('2026-12-21T15:04:05Z'),
      },
    });
    expect(ownClient.auditEntry.create).not.toHaveBeenCalled();
    expect(written(create)).toMatchObject({
      actorId: ACTOR,
      action: 'create',
      entityType: 'product',
      entityId: ENTITY,
      changes: {
        before: null,
        after: {
          sku: 'ABC-1',
          price_cents: 8990,
          created_at: '2026-12-21T15:04:05.000Z',
        },
      },
    });
    expect(written(create)['id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('update keeps only the changed fields, with the same keys on both sides', async () => {
    const { service, create, tx } = setup();
    await service.recordUpdate(tx, {
      actorId: ACTOR,
      entityType: 'product',
      entityId: ENTITY,
      before: { sku: 'A', price_cents: 8990, description: null, stock: 1 },
      after: { sku: 'A', price_cents: 7990, description: 'new', stock: 1 },
    });
    expect(written(create)).toMatchObject({
      action: 'update',
      changes: {
        before: { price_cents: 8990, description: null },
        after: { price_cents: 7990, description: 'new' },
      },
    });
  });

  it('delete has the whole resource before and a null after', async () => {
    const { service, create, tx } = setup();
    await service.recordDelete(tx, {
      actorId: null,
      entityType: 'category',
      entityId: ENTITY,
      before: { name: 'Books', description: null },
    });
    expect(written(create)).toMatchObject({
      actorId: null,
      action: 'delete',
      changes: { before: { name: 'Books', description: null }, after: null },
    });
  });

  it('never stores a password or its hash', async () => {
    const { service, create, tx } = setup();
    await service.recordCreate(tx, {
      actorId: ACTOR,
      entityType: 'user',
      entityId: ENTITY,
      after: {
        email: 'a@b.c',
        password: 'secret-secret',
        passwordHash: '$argon2id$x',
        password_hash: 'y',
      },
    });
    await service.recordUpdate(tx, {
      actorId: ACTOR,
      entityType: 'user',
      entityId: ENTITY,
      before: { name: 'A', passwordHash: 'old' },
      after: { name: 'B', passwordHash: 'new' },
    });
    await service.recordDelete(tx, {
      actorId: ACTOR,
      entityType: 'user',
      entityId: ENTITY,
      before: { email: 'a@b.c', password_hash: 'y' },
    });
    for (const [args] of create.mock.calls) {
      expect(JSON.stringify(args)).not.toMatch(
        /pass|argon2|secret-secret|old|"new"|"y"/i,
      );
    }
    expect(create.mock.calls[1]![0].data.changes).toEqual({
      before: { name: 'A' },
      after: { name: 'B' },
    });
  });

  it('drops secret keys at any depth, including inside arrays', async () => {
    const { service, create, tx } = setup();
    await service.recordCreate(tx, {
      actorId: ACTOR,
      entityType: 'user',
      entityId: ENTITY,
      after: {
        email: 'a@b.c',
        profile: { name: 'A', password: 'deep-secret', nested: { token: 't' } },
        items: [
          { id: 1, passwordHash: 'h', at: new Date('2026-12-21T00:00:00Z') },
        ],
      },
    });
    await service.recordUpdate(tx, {
      actorId: ACTOR,
      entityType: 'user',
      entityId: ENTITY,
      before: { profile: { name: 'A', password: 'p1' } },
      after: { profile: { name: 'B', password: 'p2' } },
    });
    expect(create.mock.calls[0]![0].data.changes).toEqual({
      before: null,
      after: {
        email: 'a@b.c',
        profile: { name: 'A', nested: {} },
        items: [{ id: 1, at: '2026-12-21T00:00:00.000Z' }],
      },
    });
    expect(create.mock.calls[1]![0].data.changes).toEqual({
      before: { profile: { name: 'A' } },
      after: { profile: { name: 'B' } },
    });
    for (const [args] of create.mock.calls) {
      expect(JSON.stringify(args)).not.toMatch(/deep-secret|p1|p2|"h"|"t"/);
    }
  });

  it('a failing insert rejects, so the caller transaction rolls back', async () => {
    const { service, create, tx } = setup();
    create.mockRejectedValue(new Error('db down'));
    await expect(
      service.recordCreate(tx, {
        actorId: ACTOR,
        entityType: 'user',
        entityId: ENTITY,
        after: {},
      }),
    ).rejects.toThrow('db down');
  });
});

describe('AuditService queries', () => {
  const record = {
    id: ENTITY,
    occurredAt: new Date('2026-12-21T15:04:05Z'),
    actorId: ACTOR,
    action: 'update',
    entityType: 'product',
    entityId: ENTITY,
    changes: { before: { a: 1 }, after: { a: 2 } },
  };

  it('lists newest first by default and builds the envelope', async () => {
    const list = vi.fn().mockResolvedValue({ rows: [record], total: 1 });
    const service = new AuditService({ list } as never);
    const page = await service.list({
      action: 'update',
      entity_type: 'product',
    });
    expect(list).toHaveBeenCalledWith({
      where: { action: 'update', entityType: 'product' },
      direction: 'desc',
      offset: 0,
      limit: 20,
    });
    expect(page.data[0]).toEqual({
      id: ENTITY,
      occurred_at: '2026-12-21T15:04:05.000Z',
      actor_id: ACTOR,
      action: 'update',
      entity_type: 'product',
      entity_id: ENTITY,
      changes: record.changes,
    });
    expect(page.meta).toEqual({
      page: 1,
      per_page: 20,
      total: 1,
      total_pages: 1,
    });
    expect(page.links.self).toContain('action=update');
  });

  it('passes filters, ascending sort and inclusive dates', async () => {
    const list = vi.fn().mockResolvedValue({ rows: [], total: 0 });
    const service = new AuditService({ list } as never);
    await service.list({
      sort: 'occurred_at',
      entity_id: ENTITY,
      actor_id: ACTOR,
      from: '2026-12-01T00:00:00Z',
      to: '2026-12-31T23:59:59.500+00:00',
    });
    expect(list).toHaveBeenCalledWith({
      where: {
        entityId: ENTITY,
        actorId: ACTOR,
        from: new Date('2026-12-01T00:00:00Z'),
        to: new Date('2026-12-31T23:59:59.500Z'),
      },
      direction: 'asc',
      offset: 0,
      limit: 20,
    });
  });

  it('rejects bad filters with one 422 listing each', async () => {
    const service = new AuditService({ list: vi.fn() } as never);
    const error = await service
      .list({
        action: 'x',
        entity_type: 'order',
        entity_id: 'nope',
        from: '2026-12-01',
        sort: 'id',
      })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationException);
    // sort is reported by the pagination parser first
    const sortError = (error as ValidationException).errors;
    expect(sortError.map((e) => e.field)).toContain('sort');
    const filters = await service
      .list({
        action: 'x',
        entity_type: 'order',
        entity_id: 'nope',
        from: '2026-12-01',
      })
      .catch((e: unknown) => e as ValidationException);
    expect((filters as ValidationException).errors).toEqual([
      expect.objectContaining({ field: 'entity_type', code: 'invalid_value' }),
      expect.objectContaining({ field: 'entity_id', code: 'invalid_format' }),
      expect.objectContaining({ field: 'action', code: 'invalid_value' }),
      expect.objectContaining({ field: 'from', code: 'invalid_format' }),
    ]);
  });

  it('get returns the entry, and a missing or malformed id is a 404', async () => {
    const findById = vi
      .fn()
      .mockResolvedValueOnce(record)
      .mockResolvedValue(null);
    const service = new AuditService({ findById } as never);
    expect((await service.get(ENTITY)).id).toBe(ENTITY);
    await expect(service.get(ENTITY)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.get('not-a-uuid')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(findById).toHaveBeenCalledTimes(2);
  });
});
