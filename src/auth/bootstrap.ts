import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { SETTINGS, type Settings } from '../common/settings.js';
import { AuthRepository } from './auth.repository.js';
import { hashPassword } from './auth.service.js';

/** Creates the initial admin when there are no users (A.7). Never overwrites an existing user. */
@Injectable()
export class AdminBootstrap implements OnApplicationBootstrap {
  private readonly logger = new Logger(AdminBootstrap.name);

  constructor(
    private readonly repository: AuthRepository,
    @Inject(SETTINGS) private readonly settings: Settings,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if ((await this.repository.countUsers()) > 0) return;
    try {
      await this.repository.createUser({
        id: randomUUID(),
        email: this.settings.adminEmail.toLowerCase(),
        name: 'Administrator',
        passwordHash: await hashPassword(this.settings.adminPassword),
        role: 'admin',
      });
      this.logger.log('Initial admin created.');
    } catch (error) {
      // Another instance started at the same time and created it first: nothing to do.
      if ((error as { code?: unknown }).code !== 'P2002') throw error;
    }
  }
}
