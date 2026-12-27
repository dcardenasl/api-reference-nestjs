import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../auth/auth.guard.js';
import type { CreateExportDto } from './export.dto.js';
import { ExportRepository, type JobRow } from './export.repository.js';

export const JOBS_PATH = '/api/v1/jobs';

export interface JobView {
  id: string;
  type: string;
  status: string;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  error: string | null;
  result_url: string | null;
}

export function toJobView(row: JobRow): JobView {
  return {
    id: row.id,
    type: row.type,
    status: row.status,
    created_at: row.createdAt.toISOString(),
    started_at: row.startedAt?.toISOString() ?? null,
    finished_at: row.finishedAt?.toISOString() ?? null,
    error: row.error,
    result_url:
      row.status === 'succeeded' ? `${JOBS_PATH}/${row.id}/result` : null,
  };
}

@Injectable()
export class ExportService {
  constructor(private readonly repository: ExportRepository) {}

  async create(owner: AuthUser, dto: CreateExportDto): Promise<JobView> {
    const row = await this.repository.insert({
      id: randomUUID(),
      ownerId: owner.id,
      categoryId: dto.category_id?.toLowerCase() ?? null,
      active: dto.active ?? null,
    });
    return toJobView(row);
  }

  /** A job of someone else is a 404 for a user, so its existence is not revealed (A.6). */
  private async visible(user: AuthUser, id: string): Promise<JobRow> {
    const row = await this.repository.findById(id);
    if (!row || (user.role !== 'admin' && row.ownerId !== user.id)) {
      throw new NotFoundException('Job not found.');
    }
    return row;
  }

  async get(user: AuthUser, id: string): Promise<JobView> {
    return toJobView(await this.visible(user, id));
  }

  async result(user: AuthUser, id: string): Promise<string> {
    const row = await this.visible(user, id);
    if (row.status !== 'succeeded' || row.result === null) {
      throw new ConflictException('The export has not succeeded.');
    }
    return row.result;
  }
}
