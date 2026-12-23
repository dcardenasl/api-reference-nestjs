import {
  Controller,
  Get,
  type INestApplication,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import request from 'supertest';
import { createTestApp } from '../../test/support/http.js';
import {
  buildPage,
  containsPattern,
  escapeLike,
  parseListQuery,
  toOrderBy,
  type SortSpec,
} from './pagination.js';
import { ValidationException } from './problem.js';

const SPEC: SortSpec = {
  allowed: ['name', 'created_at', 'id'],
  default: '-created_at',
};

function errorsOf(query: Record<string, unknown>) {
  try {
    parseListQuery(query, SPEC);
  } catch (error) {
    if (error instanceof ValidationException) return error.errors;
    throw error;
  }
  throw new Error('expected a ValidationException');
}

describe('parseListQuery', () => {
  it('applies the defaults', () => {
    expect(parseListQuery({}, SPEC)).toEqual({
      page: 1,
      perPage: 20,
      offset: 0,
      sort: { field: 'created_at', direction: 'desc' },
    });
  });

  it('reads page, per_page, sort and q', () => {
    expect(
      parseListQuery(
        { page: '3', per_page: '10', sort: 'name', q: ' cafe ' },
        SPEC,
      ),
    ).toEqual({
      page: 3,
      perPage: 10,
      offset: 20,
      sort: { field: 'name', direction: 'asc' },
      q: 'cafe',
    });
    expect(parseListQuery({ sort: '-name' }, SPEC).sort).toEqual({
      field: 'name',
      direction: 'desc',
    });
  });

  it('ignores an empty q and an empty sort', () => {
    const parsed = parseListQuery({ q: '', sort: '' }, SPEC);
    expect(parsed.q).toBeUndefined();
    expect(parsed.sort.field).toBe('created_at');
    expect(parseListQuery({ q: '   ' }, SPEC).q).toBeUndefined();
  });

  it('rejects out of range values with out_of_range', () => {
    expect(errorsOf({ page: '0' })).toMatchObject([
      { field: 'page', code: 'out_of_range' },
    ]);
    expect(errorsOf({ page: '-2' })).toMatchObject([
      { field: 'page', code: 'out_of_range' },
    ]);
    expect(errorsOf({ per_page: '0' })).toMatchObject([
      { field: 'per_page', code: 'out_of_range' },
    ]);
    expect(errorsOf({ per_page: '101' })).toMatchObject([
      { field: 'per_page', code: 'out_of_range' },
    ]);
    expect(errorsOf({ page: '99999999999999999999' })).toMatchObject([
      { field: 'page', code: 'out_of_range' },
    ]);
  });

  it('rejects non numeric values with invalid_format', () => {
    for (const value of ['abc', '1.5', '', '1e3', '+1', ' 1']) {
      expect(errorsOf({ page: value })).toMatchObject([
        { field: 'page', code: 'invalid_format' },
      ]);
    }
    expect(errorsOf({ per_page: 'x' })).toMatchObject([
      { field: 'per_page', code: 'invalid_format' },
    ]);
    expect(errorsOf({ page: ['1', '2'] })).toMatchObject([
      { field: 'page', code: 'invalid_format' },
    ]);
  });

  it('rejects a sort that is not listed with invalid_value', () => {
    expect(errorsOf({ sort: 'price' })).toMatchObject([
      { field: 'sort', code: 'invalid_value' },
    ]);
    expect(errorsOf({ sort: '--name' })).toMatchObject([
      { field: 'sort', code: 'invalid_value' },
    ]);
    expect(errorsOf({ sort: ['name', 'id'] })).toMatchObject([
      { field: 'sort', code: 'invalid_value' },
    ]);
  });

  it('rejects a repeated - prefix even when the field with a dash is allowed', () => {
    const odd: SortSpec = { allowed: ['name', '-name'], default: 'name' };
    for (const sort of ['--name', '---name']) {
      expect(() => parseListQuery({ sort }, odd)).toThrow(ValidationException);
    }
    expect(parseListQuery({ sort: '-name' }, odd).sort).toEqual({
      field: 'name',
      direction: 'desc',
    });
  });

  it('rejects U+0000 in q and in any other text value with invalid_format', () => {
    for (const key of ['q', 'category', 'sort']) {
      expect(errorsOf({ [key]: 'a\u0000b' })).toMatchObject([
        { field: key, code: 'invalid_format' },
      ]);
    }
    expect(errorsOf({ q: ['ok', 'a\u0000b'] })).toMatchObject([
      { field: 'q', code: 'invalid_format' },
    ]);
  });

  it('reports every bad parameter at once', () => {
    expect(
      errorsOf({ page: '0', per_page: 'x', sort: 'nope' })
        .map((e) => e.field)
        .sort(),
    ).toEqual(['page', 'per_page', 'sort']);
  });
});

describe('toOrderBy', () => {
  it('breaks ties by id ascending', () => {
    expect(toOrderBy({ field: 'name', direction: 'desc' })).toEqual([
      { name: 'desc' },
      { id: 'asc' },
    ]);
  });

  it('does not repeat id and maps API names to columns', () => {
    expect(toOrderBy({ field: 'id', direction: 'desc' })).toEqual([
      { id: 'desc' },
    ]);
    expect(
      toOrderBy(
        { field: 'created_at', direction: 'asc' },
        { created_at: 'createdAt' },
      ),
    ).toEqual([{ createdAt: 'asc' }, { id: 'asc' }]);
  });
});

describe('q escaping', () => {
  it('escapes %, _ and the backslash', () => {
    expect(escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\');
    expect(containsPattern('a%b_c')).toBe('%a\\%b\\_c%');
    expect(containsPattern('plain')).toBe('%plain%');
  });
});

describe('buildPage', () => {
  const base = { path: '/api/v1/products', data: [{ id: 'a' }] };

  it('builds meta and links for a middle page, keeping filters and order', () => {
    const page = buildPage({
      ...base,
      total: 45,
      page: 2,
      perPage: 20,
      query: {
        page: '2',
        per_page: '20',
        sort: '-name',
        q: 'a b',
        active: 'true',
      },
    });
    expect(page.meta).toEqual({
      page: 2,
      per_page: 20,
      total: 45,
      total_pages: 3,
    });
    expect(page.links).toEqual({
      self: '/api/v1/products?page=2&per_page=20&sort=-name&q=a+b&active=true',
      first: '/api/v1/products?page=1&per_page=20&sort=-name&q=a+b&active=true',
      prev: '/api/v1/products?page=1&per_page=20&sort=-name&q=a+b&active=true',
      next: '/api/v1/products?page=3&per_page=20&sort=-name&q=a+b&active=true',
      last: '/api/v1/products?page=3&per_page=20&sort=-name&q=a+b&active=true',
    });
  });

  it('fills the defaults in links and uses null for prev and next that do not exist', () => {
    const page = buildPage({
      ...base,
      total: 3,
      page: 1,
      perPage: 20,
      query: {},
    });
    expect(page.meta.total_pages).toBe(1);
    expect(page.links).toEqual({
      self: '/api/v1/products?page=1&per_page=20',
      first: '/api/v1/products?page=1&per_page=20',
      prev: null,
      next: null,
      last: '/api/v1/products?page=1&per_page=20',
    });
  });

  it('has total_pages 0 and last on page 1 when there are no rows', () => {
    const page = buildPage({
      path: '/api/v1/products',
      data: [],
      total: 0,
      page: 1,
      perPage: 20,
      query: {},
    });
    expect(page.meta).toEqual({
      page: 1,
      per_page: 20,
      total: 0,
      total_pages: 0,
    });
    expect(page.links.last).toBe('/api/v1/products?page=1&per_page=20');
    expect(page.links.next).toBeNull();
    expect(page.links.prev).toBeNull();
  });

  it('uses ceil(total / per_page)', () => {
    expect(
      buildPage({ ...base, total: 41, page: 1, perPage: 20, query: {} }).meta
        .total_pages,
    ).toBe(3);
    expect(
      buildPage({ ...base, total: 40, page: 1, perPage: 20, query: {} }).meta
        .total_pages,
    ).toBe(2);
  });

  it('keeps a page after the last one, with prev pointing to a page that exists', () => {
    const page = buildPage({
      path: '/api/v1/products',
      data: [],
      total: 45,
      page: 9,
      perPage: 20,
      query: {},
    });
    expect(page.data).toEqual([]);
    expect(page.links.next).toBeNull();
    expect(page.links.prev).toBe('/api/v1/products?page=3&per_page=20');
    expect(page.links.last).toBe('/api/v1/products?page=3&per_page=20');
  });
});

@Controller('items')
class ItemsController {
  @Get()
  list(@Query() query: Record<string, unknown>, @Req() req: Request): unknown {
    const list = parseListQuery(query, SPEC);
    return buildPage({
      data: [],
      total: 45,
      page: list.page,
      perPage: list.perPage,
      path: req.baseUrl + req.path,
      query,
    });
  }
}

describe('list endpoint', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp([ItemsController]);
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers the envelope with relative links', async () => {
    const response = await request(app.getHttpServer()).get(
      '/api/v1/items?per_page=10&sort=name&page=2',
    );
    expect(response.status).toBe(200);
    expect(response.body.meta).toEqual({
      page: 2,
      per_page: 10,
      total: 45,
      total_pages: 5,
    });
    expect(response.body.links.self).toBe(
      '/api/v1/items?page=2&per_page=10&sort=name',
    );
    expect(response.body.links.next).toBe(
      '/api/v1/items?page=3&per_page=10&sort=name',
    );
  });

  it('answers U+0000 in q with 422 invalid_format, not 500', async () => {
    const response = await request(app.getHttpServer()).get(
      '/api/v1/items?q=a%00b',
    );
    expect(response.status).toBe(422);
    expect(response.body.errors).toMatchObject([
      { field: 'q', code: 'invalid_format' },
    ]);
  });

  it('answers a bad parameter with 422 on that parameter', async () => {
    const response = await request(app.getHttpServer()).get(
      '/api/v1/items?page=abc',
    );
    expect(response.status).toBe(422);
    expect(response.headers['content-type']).toMatch(
      /^application\/problem\+json/,
    );
    expect(response.body.errors).toMatchObject([
      { field: 'page', code: 'invalid_format' },
    ]);
  });
});
