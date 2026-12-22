import { IsString, MaxLength, MinLength } from 'class-validator';
import { Nullable, OptionalField, PatchDto } from '../common/validation.js';

export class CreateCategoryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @OptionalField()
  @Nullable()
  @IsString()
  @MaxLength(500)
  description?: string | null;
}

@PatchDto()
export class UpdateCategoryDto {
  @OptionalField()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name?: string;

  @OptionalField()
  @Nullable()
  @IsString()
  @MaxLength(500)
  description?: string | null;
}
