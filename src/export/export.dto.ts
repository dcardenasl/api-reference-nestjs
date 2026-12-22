import { IsBoolean, IsUUID } from 'class-validator';
import { OptionalField } from '../common/validation.js';

/** Optional filters of a product export, with the formats of the product list filters. */
export class CreateExportDto {
  @OptionalField()
  @IsUUID()
  category_id?: string;

  @OptionalField()
  @IsBoolean()
  active?: boolean;
}
