import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { csvHeaderLine, csvRows } from './csv.js';
import {
  type ClaimedJob,
  type Cursor,
  ExportRepository,
} from './export.repository.js';

export const POLL_MS = 1000;
/** A job `running` for longer than this belongs to a worker that is gone. */
export const STALE_AFTER_MS = 5 * 60 * 1000;
export const PAGE_SIZE = 500;
export const STALE_ERROR = 'The worker stopped before finishing the export.';

/** Scheduled worker: claims pending jobs and builds their CSV, paging the products by key. */
@Injectable()
export class ExportWorker implements OnApplicationBootstrap {
  private readonly logger = new Logger(ExportWorker.name);
  private busy = false;

  constructor(private readonly repository: ExportRepository) {}

  /** Jobs left pending (or running) by a previous process are handled as soon as the app starts. */
  async onApplicationBootstrap(): Promise<void> {
    await this.tick();
  }

  @Interval(POLL_MS)
  async tick(now: Date = new Date()): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const failed = await this.repository.failStale(
        new Date(now.getTime() - STALE_AFTER_MS),
        STALE_ERROR,
      );
      if (failed > 0) this.logger.warn(`Failed ${failed} stale export(s).`);
      for (let job = await this.repository.claimNext(); job;) {
        await this.run(job);
        job = await this.repository.claimNext();
      }
    } catch (error) {
      this.logger.error(`Export worker tick failed: ${String(error)}`);
    } finally {
      this.busy = false;
    }
  }

  private async run(job: ClaimedJob): Promise<void> {
    try {
      const parts = [csvHeaderLine()];
      let cursor: Cursor | null = null;
      for (;;) {
        const page = await this.repository.productsPage(
          { categoryId: job.categoryId, active: job.active },
          cursor,
          PAGE_SIZE,
        );
        parts.push(csvRows(page.rows));
        if (page.rows.length < PAGE_SIZE || !page.next) break;
        cursor = page.next;
      }
      await this.repository.finish(job.id, parts.join(''));
    } catch (error) {
      this.logger.error(`Export ${job.id} failed: ${String(error)}`);
      await this.repository.fail(
        job.id,
        error instanceof Error ? error.message : 'Export failed.',
      );
    }
  }
}
