import { PrismaService } from './prisma.service.js';

describe('PrismaService', () => {
  it('is built from the DATABASE_URL setting through the pg adapter, without connecting', async () => {
    const service = new PrismaService({
      databaseUrl: 'postgresql://u:p@localhost:1/db',
      jwtSecret: 'x'.repeat(32),
      accessTokenTtlSeconds: 900,
      refreshTokenTtlSeconds: 604800,
      adminEmail: 'a@b.c',
      adminPassword: 'p',
    });
    expect(service).toBeDefined();
    await service.onModuleDestroy();
  });
});
