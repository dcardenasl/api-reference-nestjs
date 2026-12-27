import {
  IsBoolean,
  IsInt,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  EmptyIsRequired,
  Nullable,
  OptionalField,
  PatchDto,
  Trimmed,
} from '../common/validation.js';

const SKU_PATTERN = /^[A-Za-z0-9._-]+$/;
export const MAX_PRICE_CENTS = 100_000_000;
/** Largest value of the `integer` stock column. */
const MAX_STOCK = 2_147_483_647;

export class CreateProductDto {
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  @Matches(SKU_PATTERN)
  sku!: string;

  @Trimmed()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @OptionalField()
  @Nullable()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsInt()
  @Min(0)
  @Max(MAX_PRICE_CENTS)
  price_cents!: number;

  @EmptyIsRequired()
  @IsUUID()
  category_id!: string;

  @OptionalField()
  @IsInt()
  @Min(0)
  @Max(MAX_STOCK)
  stock?: number;

  @OptionalField()
  @IsBoolean()
  active?: boolean;
}

@PatchDto()
export class UpdateProductDto {
  @OptionalField()
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  @Matches(SKU_PATTERN)
  sku?: string;

  @OptionalField()
  @Trimmed()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @OptionalField()
  @Nullable()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @OptionalField()
  @IsInt()
  @Min(0)
  @Max(MAX_PRICE_CENTS)
  price_cents?: number;

  @OptionalField()
  @IsUUID()
  category_id?: string;

  @OptionalField()
  @IsInt()
  @Min(0)
  @Max(MAX_STOCK)
  stock?: number;

  @OptionalField()
  @IsBoolean()
  active?: boolean;
}
