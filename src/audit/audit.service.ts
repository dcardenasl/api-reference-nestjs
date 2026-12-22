import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client.js';
import {
  buildPage,
  type ListQuery,
  type Page,
  parseListQuery,
} from '../common/pagination.js';
import { type FieldError, ValidationException } from '../common/problem.js';
import {
  AuditRepository,
  type AuditRecord,
  type AuditWhere,
} from './audit.repository.js';

export type AuditAction = 'create' | 'update' | 'delete';
export type AuditEntityType = 'user' | 'category' | 'product';

export const AUDIT_PATH = '/api/v1/audit-entries';
const ACTIONS: readonly string[] = ['create', 'update', 'delete'];
const ENTITY_TYPES: readonly string[] = ['user', 'category', 'product'];
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const RFC3339 =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/i;
/** Any key that could carry a credential is dropped from `changes` (A.4). */
const SECRET_KEY = /pass(word|wd)|secret|token|hash/i;

export type Snapshot = Record<string, unknown>;

export interface AuditInput {
  actorId: string | null;
  entityType: AuditEntityType;
  entityId: string;
  /** Resource fields in API naming (`price_cents`); required for update and delete. */
  before?: Snapshot | null;
  /** Resource fields in API naming; required for create and update. */
  after?: Snapshot | null;
}

export interface AuditEntryView {
  id: string;
  occurred_at: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  changes: unknown;
}

/** JSON-safe copy of a snapshot without secret fields: bigint to number, Date to RFC 3339. */
function clean(snapshot: Snapshot): Snapshot {
  return cleanObject(snapshot);
}

/** Recursive: secret keys are dropped at any depth, including inside arrays. */
function cleanValue(value: unknown): unknown {
  if (typeof value === 'bigint') return Number(value);
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    return value.map((item) => {
      const cleaned = cleanValue(item);
      return cleaned === undefined ? null : cleaned;
    });
  }
  if (value !== null && typeof value === 'object') {
    return cleanObject(value as Snapshot);
  }
  return value;
}

function cleanObject(source: Snapshot): Snapshot {
  const out: Snapshot = {};
  for (const [key, value] of Object.entries(source)) {
    if (SECRET_KEY.test(key) || value === undefined) continue;
    out[key] = cleanValue(value);
  }
  return out;
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function invalid(field: string, code: FieldError['code'], message: string) {
  return { field, code, message } satisfies FieldError;
}

function single(raw: unknown, field: string, errors: FieldError[]) {
  if (raw === undefined || raw === '') return undefined;
  if (typeof raw !== 'string') {
    errors.push(
      invalid(field, 'invalid_format', `${field} must be one value.`),
    );
    return undefined;
  }
  return raw;
}

function parseFilters(raw: Record<string, unknown>): AuditWhere {
  const errors: FieldError[] = [];
  const where: AuditWhere = {};
  const choice = (field: string, allowed: readonly string[]) => {
    const value = single(raw[field], field, errors);
    if (value === undefined) return undefined;
    if (!allowed.includes(value)) {
      errors.push(
        invalid(
          field,
          'invalid_value',
          `${field} must be one of: ${allowed.join(', ')}.`,
        ),
      );
      return undefined;
    }
    return value;
  };
  const uuid = (field: string) => {
    const value = single(raw[field], field, errors);
    if (value === undefined) return undefined;
    if (!UUID.test(value)) {
      errors.push(invalid(field, 'invalid_format', `${field} must be a UUID.`));
      return undefined;
    }
    return value;
  };
  const date = (field: string) => {
    const value = single(raw[field], field, errors);
    if (value === undefined) return undefined;
    const parsed = new Date(value);
    if (!RFC3339.test(value) || Number.isNaN(parsed.getTime())) {
      errors.push(
        invalid(field, 'invalid_format', `${field} must be an RFC 3339 date.`),
      );
      return undefined;
    }
    return parsed;
  };
  const entityType = choice('entity_type', ENTITY_TYPES);
  const entityId = uuid('entity_id');
  const actorId = uuid('actor_id');
  const action = choice('action', ACTIONS);
  const from = date('from');
  const to = date('to');
  if (errors.length > 0) throw new ValidationException(errors);
  if (entityType) where.entityType = entityType;
  if (entityId) where.entityId = entityId;
  if (actorId) where.actorId = actorId;
  if (action) where.action = action;
  if (from) where.from = from;
  if (to) where.to = to;
  return where;
}

function toView(record: AuditRecord): AuditEntryView {
  return {
    id: record.id,
    occurred_at: record.occurredAt.toISOString(),
    actor_id: record.actorId,
    action: record.action,
    entity_type: record.entityType,
    entity_id: record.entityId,
    changes: record.changes,
  };
}

@Injectable()
export class AuditService {
  constructor(private readonly repository: AuditRepository) {}

  /** Records a create: `before` is null and `after` holds the new resource. */
  recordCreate(tx: Prisma.TransactionClient, input: AuditInput): Promise<void> {
    return this.write(tx, 'create', input, null, clean(input.after ?? {}));
  }

  /** Records an update: `before` and `after` keep only the changed fields, with the same keys. */
  recordUpdate(tx: Prisma.TransactionClient, input: AuditInput): Promise<void> {
    const before = clean(input.before ?? {});
    const after = clean(input.after ?? {});
    const changedBefore: Snapshot = {};
    const changedAfter: Snapshot = {};
    for (const key of new Set([
      ...Object.keys(before),
      ...Object.keys(after),
    ])) {
      if (sameValue(before[key], after[key])) continue;
      changedBefore[key] = before[key] ?? null;
      changedAfter[key] = after[key] ?? null;
    }
    return this.write(tx, 'update', input, changedBefore, changedAfter);
  }

  /** Records a delete: `before` holds the removed resource and `after` is null. */
  recordDelete(tx: Prisma.TransactionClient, input: AuditInput): Promise<void> {
    return this.write(tx, 'delete', input, clean(input.before ?? {}), null);
  }

  private write(
    tx: Prisma.TransactionClient,
    action: AuditAction,
    input: AuditInput,
    before: Snapshot | null,
    after: Snapshot | null,
  ): Promise<void> {
    // Written through the caller's transaction: the entry exists if and only if the write committed.
    return this.repository.insert(tx, {
      id: randomUUID(),
      actorId: input.actorId,
      action,
      entityType: input.entityType,
      entityId: input.entityId,
      changes: { before, after } as Prisma.InputJsonValue,
    });
  }

  async list(raw: Record<string, unknown>): Promise<Page<AuditEntryView>> {
    const query: ListQuery = parseListQuery(raw, {
      allowed: ['occurred_at'],
      default: '-occurred_at',
    });
    const where = parseFilters(raw);
    const { rows, total } = await this.repository.list({
      where,
      direction: query.sort.direction,
      offset: query.offset,
      limit: query.perPage,
    });
    return buildPage({
      data: rows.map(toView),
      total,
      page: query.page,
      perPage: query.perPage,
      path: AUDIT_PATH,
      query: raw,
    });
  }

  async get(id: string): Promise<AuditEntryView> {
    // A malformed identifier is reported exactly like a missing one (A.1).
    const record = UUID.test(id) ? await this.repository.findById(id) : null;
    if (!record) throw new NotFoundException('Audit entry not found.');
    return toView(record);
  }
}
