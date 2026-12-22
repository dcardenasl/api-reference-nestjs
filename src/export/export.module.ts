import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { ExportController } from './export.controller.js';
import { ExportRepository } from './export.repository.js';
import { ExportService } from './export.service.js';
import { ExportWorker } from './export.worker.js';

@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [ExportController],
  providers: [ExportRepository, ExportService, ExportWorker],
})
export class ExportModule {}
