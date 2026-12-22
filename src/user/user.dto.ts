import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsString,
  MaxLength,
  MinLength,
  ValidateBy,
} from 'class-validator';
import { OptionalField, PatchDto } from '../common/validation.js';

export const USER_ROLES = ['admin', 'user'] as const;
export type Role = (typeof USER_ROLES)[number];

/**
 * 1 to 100 characters after trimming (A.4). The constraint names `minLength` and `maxLength` make the
 * validation pipe report `too_short` and `too_long`.
 */
const trimmedName = (): PropertyDecorator => (target, key) => {
  ValidateBy({
    name: 'minLength',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'string' && value.trim().length >= 1,
      defaultMessage: () => 'name must not be blank.',
    },
  })(target, key);
  ValidateBy({
    name: 'maxLength',
    validator: {
      validate: (value: unknown) =>
        typeof value !== 'string' || value.trim().length <= 100,
      defaultMessage: () => 'name must be at most 100 characters.',
    },
  })(target, key);
  IsString()(target, key);
};

export class CreateUserDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @trimmedName()
  name!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;

  @OptionalField()
  @IsIn(USER_ROLES)
  role?: Role;
}

@PatchDto()
export class UpdateUserDto {
  @OptionalField()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @OptionalField()
  @trimmedName()
  name?: string;

  @OptionalField()
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password?: string;

  @OptionalField()
  @IsIn(USER_ROLES)
  role?: Role;

  @OptionalField()
  @IsBoolean()
  active?: boolean;
}

@PatchDto()
export class UpdateCurrentUserDto {
  @OptionalField()
  @trimmedName()
  name?: string;

  @OptionalField()
  @IsString()
  @MaxLength(128)
  current_password?: string;

  @OptionalField()
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  new_password?: string;
}
