import { Module } from '@nestjs/common';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CommonModule } from './common/common.module.js';
import { HealthModule } from './health/health.module.js';

@Module({ imports: [CommonModule, AuthModule, AuditModule, HealthModule] })
export class AppModule {}
