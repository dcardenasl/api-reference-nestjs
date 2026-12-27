import {
  Body,
  Controller,
  type INestApplication,
  Patch,
  Post,
} from '@nestjs/common';
import {
  IsBoolean,
  IsEmail,
  IsInt,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import request from 'supertest';
import { createTestApp } from '../../test/support/http.js';
import { isPresent, Nullable, OptionalField, PatchDto } from './validation.js';

class CreateProductDto {
  @IsString()
  @MinLength(3)
  @MaxLength(10)
  @Matches(/^[A-Za-z0-9]+$/)
  sku!: string;

  @IsInt()
  @Min(0)
  @Max(1000)
  price_cents!: number;

  @OptionalField()
  @IsBoolean()
  active?: boolean;

  @OptionalField()
  @IsEmail()
  email?: string;
}

@PatchDto()
class PatchProductDto {
  @OptionalField()
  @IsString()
  name?: string;

  @OptionalField()
  @Nullable()
  @IsString()
  description?: string | null;
}

@Controller('products')
class ProductsController {
  @Post()
  create(@Body() body: CreateProductDto): unknown {
    return body;
  }

  @Patch()
  patch(@Body() body: PatchProductDto): unknown {
    return {
      name: isPresent(body, 'name') ? 'present' : 'absent',
      description: isPresent(body, 'description')
        ? body.description === null
          ? 'null'
          : 'present'
        : 'absent',
      keys: Object.keys(body),
    };
  }
}

describe('strict validation', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp([ProductsController]);
  });

  afterAll(async () => {
    await app.close();
  });

  const post = (body: unknown) =>
    request(app.getHttpServer())
      .post('/api/v1/products')
      .send(body as object);
  const patch = (body: unknown) =>
    request(app.getHttpServer())
      .patch('/api/v1/products')
      .send(body as object);

  it('accepts a valid body and returns the fields the client sent', async () => {
    const response = await post({ sku: 'ABC123', price_cents: 100 });
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ sku: 'ABC123', price_cents: 100 });
  });

  it('answers an unknown field with 422 unknown_field', async () => {
    const response = await post({
      sku: 'ABC123',
      price_cents: 100,
      color: 'red',
    });
    expect(response.status).toBe(422);
    expect(response.body.errors).toMatchObject([
      { field: 'color', code: 'unknown_field' },
    ]);
  });

  it('answers U+0000 in a body string with 422 invalid_format on that field', async () => {
    const response = await post({ sku: 'ABC\u0000123', price_cents: 100 });
    expect(response.status).toBe(422);
    expect(response.body.errors).toMatchObject([
      { field: 'sku', code: 'invalid_format' },
    ]);
  });

  it('finds U+0000 in nested values, in objects and in arrays', async () => {
    const response = await post({
      sku: 'ABC123',
      price_cents: 100,
      extra: { list: ['ok', 'a\u0000b'] },
    });
    expect(response.status).toBe(422);
    expect(response.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: 'extra.list.1',
          code: 'invalid_format',
        }),
      ]),
    );
  });

  it('finds U+0000 in arrays nested in arrays and in objects in arrays', async () => {
    const response = await post({
      sku: 'ABC123',
      price_cents: 100,
      extra: [['ok', ['x\u0000']], { deep: 'a\u0000b' }],
    });
    expect(response.status).toBe(422);
    expect(response.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: 'extra.0.1.0',
          code: 'invalid_format',
        }),
        expect.objectContaining({
          field: 'extra.1.deep',
          code: 'invalid_format',
        }),
      ]),
    );
  });

  it('answers a root array body that carries U+0000 with a 4xx, never 500', async () => {
    const response = await post(['a\u0000b']);
    expect(response.status).toBe(400);
  });

  it('answers U+0000 in a PATCH body with 422 invalid_format', async () => {
    const response = await patch({ name: 'a\u0000b' });
    expect(response.status).toBe(422);
    expect(response.body.errors).toMatchObject([
      { field: 'name', code: 'invalid_format' },
    ]);
  });

  it('treats a __proto__ key as an unknown field, not as a prototype', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Content-Type', 'application/json')
      .send('{"sku":"ABC123","price_cents":1,"__proto__":{"admin":true}}');
    expect(response.status).toBe(422);
    expect(response.body.errors).toMatchObject([
      { field: '__proto__', code: 'unknown_field' },
    ]);
  });

  it('treats names inherited from Object as unknown fields', async () => {
    const response = await post({
      sku: 'ABC123',
      price_cents: 1,
      constructor: 1,
      toString: 2,
    });
    expect(response.status).toBe(422);
    expect(response.body.errors).toMatchObject([
      { field: 'constructor', code: 'unknown_field' },
      { field: 'toString', code: 'unknown_field' },
    ]);
  });

  it('does not coerce a string into a number', async () => {
    const response = await post({ sku: 'ABC123', price_cents: '100' });
    expect(response.status).toBe(422);
    expect(response.body.errors).toMatchObject([
      { field: 'price_cents', code: 'invalid_format' },
    ]);
    const decimal = await post({ sku: 'ABC123', price_cents: 10.5 });
    expect(decimal.body.errors).toMatchObject([
      { field: 'price_cents', code: 'invalid_format' },
    ]);
    const bool = await post({ sku: 'ABC123', price_cents: 1, active: 'true' });
    expect(bool.body.errors).toMatchObject([
      { field: 'active', code: 'invalid_format' },
    ]);
  });

  it('maps constraints to the A.2 codes, one error per field', async () => {
    const missing = await post({});
    expect(missing.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'sku', code: 'required' }),
        expect.objectContaining({ field: 'price_cents', code: 'required' }),
      ]),
    );
    expect(missing.body.errors).toHaveLength(2);
    expect(
      (await post({ sku: 'AB', price_cents: 1 })).body.errors,
    ).toMatchObject([{ field: 'sku', code: 'too_short' }]);
    expect(
      (await post({ sku: 'ABCDEFGHIJK', price_cents: 1 })).body.errors,
    ).toMatchObject([{ field: 'sku', code: 'too_long' }]);
    expect(
      (await post({ sku: 'AB-12', price_cents: 1 })).body.errors,
    ).toMatchObject([{ field: 'sku', code: 'invalid_format' }]);
    expect(
      (await post({ sku: 'ABC', price_cents: -1 })).body.errors,
    ).toMatchObject([{ field: 'price_cents', code: 'out_of_range' }]);
    expect(
      (await post({ sku: 'ABC', price_cents: 1, email: 'nope' })).body.errors,
    ).toMatchObject([{ field: 'email', code: 'invalid_format' }]);
  });

  it('treats null on a field that is not nullable as invalid, not as absent', async () => {
    const response = await post({ sku: 'ABC', price_cents: 1, active: null });
    expect(response.status).toBe(422);
    expect(response.body.errors).toMatchObject([
      { field: 'active', code: 'required' },
    ]);
  });

  it('PATCH tells an absent field from an explicit null', async () => {
    const absent = await patch({ name: 'x' });
    expect(absent.status).toBe(200);
    expect(absent.body).toEqual({
      name: 'present',
      description: 'absent',
      keys: ['name'],
    });

    const cleared = await patch({ description: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body).toEqual({
      name: 'absent',
      description: 'null',
      keys: ['description'],
    });

    const set = await patch({ description: 'text' });
    expect(set.body.description).toBe('present');
  });

  it('PATCH rejects null on a field that is not nullable', async () => {
    const response = await patch({ name: null });
    expect(response.status).toBe(422);
    expect(response.body.errors).toMatchObject([
      { field: 'name', code: 'required' },
    ]);
  });

  it('PATCH with an empty object is 422 required on body', async () => {
    const response = await patch({});
    expect(response.status).toBe(422);
    expect(response.body.errors).toMatchObject([
      { field: 'body', code: 'required' },
    ]);
  });

  it('PATCH rejects unknown fields too', async () => {
    const response = await patch({ role: 'admin' });
    expect(response.status).toBe(422);
    expect(response.body.errors).toMatchObject([
      { field: 'role', code: 'unknown_field' },
    ]);
  });
});
