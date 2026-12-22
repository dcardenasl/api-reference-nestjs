import type { INestApplication } from '@nestjs/common';

/** Global HTTP configuration shared by main.ts and the tests. */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api/v1');
}
