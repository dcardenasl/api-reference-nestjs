import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaService } from './prisma.service.js';

vi.mock('@prisma/adapter-pg', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@prisma/adapter-pg')>();
  return {
    PrismaPg: vi.fn(function (
      config: ConstructorParameters<typeof actual.PrismaPg>[0],
    ) {
      return new actual.PrismaPg(config);
    }),
  };
});

const settings = {
  databaseUrl: 'postgresql://u:p@localhost:1/db',
  dbPoolSize: 7,
  jwtSecret: 'x'.repeat(32),
  accessTokenTtlSeconds: 900,
  refreshTokenTtlSeconds: 604800,
  adminEmail: 'a@b.c',
  adminPassword: 'p',
};

describe('PrismaService', () => {
  it('is built from the DATABASE_URL setting through the pg adapter, without connecting', async () => {
    const service = new PrismaService(settings);
    expect(service).toBeDefined();
    await service.onModuleDestroy();
  });

  it('passes DB_POOL_SIZE to the pg adapter as the pool maximum', async () => {
    const service = new PrismaService(settings);
    expect(PrismaPg).toHaveBeenCalledWith({
      connectionString: settings.databaseUrl,
      max: 7,
    });
    await service.onModuleDestroy();
  });
});
