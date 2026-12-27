import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { UserController } from './user.controller.js';
import { UserRepository } from './user.repository.js';
import { UserService } from './user.service.js';

@Module({
  imports: [AuditModule],
  controllers: [UserController],
  providers: [UserRepository, UserService],
})
export class UserModule {}
