import { Module } from '@nestjs/common';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CategoryModule } from './category/category.module.js';
import { CommonModule } from './common/common.module.js';
import { ExportModule } from './export/export.module.js';
import { HealthModule } from './health/health.module.js';
import { ProductModule } from './product/product.module.js';
import { UserModule } from './user/user.module.js';

@Module({
  imports: [
    CommonModule,
    AuthModule,
    AuditModule,
    HealthModule,
    UserModule,
    CategoryModule,
    ProductModule,
    ExportModule,
  ],
})
export class AppModule {}
