import { CreateProductDto } from '../product/product.dto.js';
import { parseListQuery, type SortSpec } from './pagination.js';
import { ValidationException } from './problem.js';
import { StrictValidationPipe } from './validation.js';

const SPEC: SortSpec = { allowed: ['id'], default: 'id' };
const VALID = {
  sku: 'KB-100',
  name: 'Keyboard',
  price_cents: 8990,
  category_id: '0b6f7c1e-3c1a-4f55-8a52-6d1f2f0c9a11',
};

function listErrors(q: string) {
  try {
    parseListQuery({ q }, SPEC);
  } catch (error) {
    if (error instanceof ValidationException) return error.errors;
    throw error;
  }
  return [];
}

async function bodyErrors(body: Record<string, unknown>) {
  try {
    await new StrictValidationPipe().transform(body, {
      type: 'body',
      metatype: CreateProductDto,
    });
  } catch (error) {
    if (error instanceof ValidationException) return error.errors;
    throw error;
  }
  return [];
}

describe('contract rules v0.2', () => {
  it('q of 201 code points is 422 too_long and 200 is accepted', () => {
    expect(listErrors('a'.repeat(201))).toMatchObject([
      { field: 'q', code: 'too_long' },
    ]);
    expect(listErrors('a'.repeat(200))).toEqual([]);
  });

  it('counts code points, not UTF-16 units', () => {
    expect(listErrors('😀'.repeat(200))).toEqual([]);
    expect(listErrors('😀'.repeat(201))).toMatchObject([
      { field: 'q', code: 'too_long' },
    ]);
  });

  it('measures q after trimming', () => {
    expect(listErrors(` ${'a'.repeat(200)} `)).toEqual([]);
  });

  it('an empty category_id is required; a non-UUID stays invalid_format', async () => {
    expect(await bodyErrors({ ...VALID, category_id: '' })).toMatchObject([
      { field: 'category_id', code: 'required' },
    ]);
    expect(await bodyErrors({ ...VALID, category_id: 'nope' })).toMatchObject([
      { field: 'category_id', code: 'invalid_format' },
    ]);
    expect(await bodyErrors(VALID)).toEqual([]);
  });
});
