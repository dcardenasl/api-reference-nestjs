import { Controller, Get, Param, Query } from '@nestjs/common';
import { Roles } from '../auth/roles.decorator.js';
import type { Page } from '../common/pagination.js';
import { type AuditEntryView, AuditService } from './audit.service.js';

/** Read-only: the audit trail has no write routes (A.6). */
@Roles('admin')
@Controller('audit-entries')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  listAuditEntries(
    @Query() query: Record<string, unknown>,
  ): Promise<Page<AuditEntryView>> {
    return this.audit.list(query);
  }

  @Get(':id')
  getAuditEntry(@Param('id') id: string): Promise<AuditEntryView> {
    return this.audit.get(id);
  }
}
