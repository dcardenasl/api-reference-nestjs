import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { configureApp } from '../../src/app.setup.js';

/** Boots a Nest app with the global HTTP configuration and only the given controllers. */
export async function createTestApp(
  controllers: Type<unknown>[],
): Promise<INestApplication> {
  const module = await Test.createTestingModule({ controllers }).compile();
  const app = module.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}
