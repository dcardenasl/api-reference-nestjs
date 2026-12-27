import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../common/prisma.service.js';

export interface AuditRow {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  changes: Prisma.InputJsonValue;
}

export interface AuditRecord {
  id: string;
  occurredAt: Date;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  changes: unknown;
}

export interface AuditWhere {
  entityType?: string;
  entityId?: string;
  actorId?: string;
  action?: string;
  from?: Date;
  to?: Date;
}

/** Data access of the audit feature. */
@Injectable()
export class AuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Inserts through `db`, the transaction of the write being audited, so both commit or roll back together. */
  async insert(db: Prisma.TransactionClient, row: AuditRow): Promise<void> {
    await db.auditEntry.create({ data: row });
  }

  findById(id: string): Promise<AuditRecord | null> {
    return this.prisma.auditEntry.findUnique({ where: { id } });
  }

  async list(input: {
    where: AuditWhere;
    direction: 'asc' | 'desc';
    offset: number;
    limit: number;
  }): Promise<{ rows: AuditRecord[]; total: number }> {
    const { where, direction, offset, limit } = input;
    const filter: Prisma.AuditEntryWhereInput = {
      ...(where.entityType && { entityType: where.entityType }),
      ...(where.entityId && { entityId: where.entityId }),
      ...(where.actorId && { actorId: where.actorId }),
      ...(where.action && { action: where.action }),
      ...((where.from || where.to) && {
        occurredAt: {
          ...(where.from && { gte: where.from }),
          ...(where.to && { lte: where.to }),
        },
      }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.auditEntry.findMany({
        where: filter,
        orderBy: [{ occurredAt: direction }, { id: 'asc' }],
        skip: offset,
        take: limit,
      }),
      this.prisma.auditEntry.count({ where: filter }),
    ]);
    return { rows, total };
  }
}
