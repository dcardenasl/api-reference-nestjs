import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';
import { loadSettings, SETTINGS } from './settings.js';

@Global()
@Module({
  providers: [
    { provide: SETTINGS, useFactory: () => loadSettings(process.env) },
    PrismaService,
  ],
  exports: [SETTINGS, PrismaService],
})
export class CommonModule {}
