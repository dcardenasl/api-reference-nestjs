import type { INestApplication } from '@nestjs/common';
import { ProblemFilter, requireJsonContentType } from './common/problem.js';
import { StrictValidationPipe } from './common/validation.js';

/** Global HTTP configuration shared by main.ts and the tests. */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api/v1');
  // Registered before Nest adds its body parsers, so a wrong Content-Type is rejected before parsing.
  app.use(requireJsonContentType);
  app.useGlobalFilters(new ProblemFilter());
  app.useGlobalPipes(new StrictValidationPipe());
}
