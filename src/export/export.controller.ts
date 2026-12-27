import { Body, Controller, Get, Param, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import { UuidParamPipe } from '../common/validation.js';
import { CreateExportDto } from './export.dto.js';
import { ExportService, JOBS_PATH, type JobView } from './export.service.js';

/** Any authenticated user may export; reading a job needs to be its owner or an admin (checked by the service). */
@Controller()
export class ExportController {
  constructor(private readonly exports: ExportService) {}

  @Post('products/exports')
  async createProductExport(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateExportDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<JobView> {
    const job = await this.exports.create(req.user!, body);
    res.status(202).location(`${JOBS_PATH}/${job.id}`);
    return job;
  }

  @Get('jobs/:id')
  getJob(
    @Req() req: AuthenticatedRequest,
    @Param('id', UuidParamPipe) id: string,
  ): Promise<JobView> {
    return this.exports.get(req.user!, id);
  }

  @Get('jobs/:id/result')
  async getJobResult(
    @Req() req: AuthenticatedRequest,
    @Param('id', UuidParamPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const csv = await this.exports.result(req.user!, id);
    res
      .setHeader('Content-Type', 'text/csv; charset=utf-8')
      .setHeader(
        'Content-Disposition',
        `attachment; filename="products-${id}.csv"`,
      );
    return csv;
  }
}
