import { type INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../app.setup.js';
import { AuditService } from '../audit/audit.service.js';
import { JwtAuthGuard } from '../auth/auth.guard.js';
import { ProductController } from './product.controller.js';
import {
  type NewProduct,
  type ProductPatch,
  ProductRepository,
  type ProductRow,
  type ProductTx,
} from './product.repository.js';
import { ProductService } from './product.service.js';

const SECRET = 'product-secret-product-secret-0123456789';
const ME = '11111111-1111-4111-8111-111111111111';
const MISSING = '99999999-9999-4999-8999-999999999999';
const CAT = '5a1c7e92-0b3d-4f6a-8e21-9c4d7b3a6f10';
const CAT2 = '6b2d8fa3-1c4e-4a7b-9f32-ad5e8c4b7a21';
const P1 = 'a1111111-1111-4111-8111-111111111111';
const P2 = 'a2222222-2222-4222-8222-222222222222';
const T0 = new Date('2026-12-01T00:00:00Z');

/** In-memory repository; a transaction restores the state when its work throws. */
class FakeRepository {
  products: ProductRow[] = [];
  categories = new Set<string>();
  lastList: unknown;
  insertError: unknown;
  updateError: unknown;

  findById(id: string) {
    return Promise.resolve(this.products.find((p) => p.id === id) ?? null);
  }

  list(input: unknown) {
    this.lastList = input;
    return Promise.resolve({
      rows: this.products,
      total: this.products.length,
    });
  }

  async transaction<T>(work: (tx: ProductTx) => Promise<T>): Promise<T> {
    const saved = this.products.map((p) => ({ ...p }));
    try {
      return await work(this.tx());
    } catch (error) {
      this.products = saved;
      throw error;
    }
  }

  private tx(): ProductTx {
    return {
      client: {} as ProductTx['client'],
      lock: (id) => {
        const found = this.products.find((p) => p.id === id);
        return Promise.resolve(found ? { ...found } : null);
      },
      skuTaken: (sku, exceptId) =>
        Promise.resolve(
          this.products.some(
            (p) =>
              p.sku.toLowerCase() === sku.toLowerCase() && p.id !== exceptId,
          ),
        ),
      categoryExists: (id) => Promise.resolve(this.categories.has(id)),
      insert: (input: NewProduct) => {
        if (this.insertError) return Promise.reject(this.insertError);
        const created = { ...input, createdAt: T0, updatedAt: T0 };
        this.products.push(created);
        return Promise.resolve({ ...created });
      },
      update: (id: string, patch: ProductPatch, at: Date) => {
        if (this.updateError) return Promise.reject(this.updateError);
        const found = this.products.find((p) => p.id === id)!;
        Object.assign(found, patch, { updatedAt: at });
        return Promise.resolve({ ...found });
      },
      remove: (id) => {
        this.products = this.products.filter((p) => p.id !== id);
        return Promise.resolve();
      },
    };
  }
}

type AuditRepo = ConstructorParameters<typeof AuditService>[0];
interface Entry {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  changes: {
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
  };
}

function product(id: string, sku: string, extra: Partial<ProductRow> = {}) {
  return {
    id,
    sku,
    name: `Product ${sku}`,
    description: null,
    priceCents: 1000,
    categoryId: CAT,
    stock: 3,
    active: true,
    createdAt: T0,
    updatedAt: T0,
    ...extra,
  } satisfies ProductRow;
}

const VALID = {
  sku: 'KB-100',
  name: 'Keyboard',
  price_cents: 8990,
  category_id: CAT,
};

describe('product operations', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let repo: FakeRepository;
  let entries: Entry[];

  beforeAll(async () => {
    repo = new FakeRepository();
    const module = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET })],
      controllers: [ProductController],
      providers: [
        ProductService,
        { provide: ProductRepository, useValue: repo },
        {
          provide: AuditService,
          useFactory: () =>
            new AuditService({
              insert: (_db: unknown, entry: Entry) => {
                entries.push(entry);
                return Promise.resolve();
              },
            } as unknown as AuditRepo),
        },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
      ],
    }).compile();
    jwt = module.get(JwtService);
    app = module.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    entries = [];
    repo.products = [
      product(P1, 'KB-1', { description: 'first' }),
      product(P2, 'MS_2', { categoryId: CAT2, active: false }),
    ];
    repo.categories = new Set([CAT, CAT2]);
    repo.insertError = undefined;
    repo.updateError = undefined;
  });

  const http = () => request(app.getHttpServer());
  const bearer = async (role = 'user') =>
    `Bearer ${await jwt.signAsync({ sub: ME, role }, { expiresIn: 60 })}`;
  const errors = (response: request.Response) =>
    (response.body as { errors?: { field: string; code: string }[] }).errors;
  const post = async (body: unknown) =>
    http()
      .post('/api/v1/products')
      .set('Authorization', await bearer())
      .send(body as object);
  const patch = async (id: string, body: unknown) =>
    http()
      .patch(`/api/v1/products/${id}`)
      .set('Authorization', await bearer())
      .send(body as object);

  describe('listProducts', () => {
    it('defaults: newest first, no filters, envelope with links', async () => {
      const response = await http()
        .get('/api/v1/products')
        .set('Authorization', await bearer());
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        meta: { page: 1, per_page: 20, total: 2, total_pages: 1 },
        links: { self: '/api/v1/products?page=1&per_page=20', next: null },
      });
      expect(repo.lastList).toEqual({
        filters: {},
        sortField: 'created_at',
        direction: 'desc',
        offset: 0,
        limit: 20,
      });
    });

    it('reads every filter, the search text and the sort', async () => {
      const response = await http()
        .get(
          `/api/v1/products?category_id=${CAT.toUpperCase()}&active=false&min_price_cents=0&max_price_cents=5000&q=%20kb_%20&sort=-price_cents&page=3&per_page=5`,
        )
        .set('Authorization', await bearer());
      expect(response.status).toBe(200);
      expect(repo.lastList).toEqual({
        filters: {
          categoryId: CAT,
          active: false,
          minPriceCents: 0,
          maxPriceCents: 5000,
          q: 'kb_',
        },
        sortField: 'price_cents',
        direction: 'desc',
        offset: 10,
        limit: 5,
      });
      const self = (response.body as { links: { self: string } }).links.self;
      expect(self).toContain('active=false');
      expect(self).toContain('sort=-price_cents');
    });

    it.each([
      ['category_id=nope', 'category_id', 'invalid_format'],
      ['active=maybe', 'active', 'invalid_format'],
      ['min_price_cents=abc', 'min_price_cents', 'invalid_format'],
      ['min_price_cents=-1', 'min_price_cents', 'out_of_range'],
      ['max_price_cents=1.5', 'max_price_cents', 'invalid_format'],
      ['sort=sku', 'sort', 'invalid_value'],
      ['per_page=101', 'per_page', 'out_of_range'],
    ])('%s is 422 on %s with %s', async (query, field, code) => {
      const response = await http()
        .get(`/api/v1/products?${query}`)
        .set('Authorization', await bearer());
      expect(response.status).toBe(422);
      expect(errors(response)).toEqual([
        expect.objectContaining({ field, code }),
      ]);
    });

    it('requires a token', async () => {
      expect((await http().get('/api/v1/products')).status).toBe(401);
    });
  });

  describe('getProduct', () => {
    it('returns the product with price_cents as an integer', async () => {
      const response = await http()
        .get(`/api/v1/products/${P1}`)
        .set('Authorization', await bearer());
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        id: P1,
        sku: 'KB-1',
        name: 'Product KB-1',
        description: 'first',
        price_cents: 1000,
        category_id: CAT,
        stock: 3,
        active: true,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      });
    });

    it('an unknown id and a malformed id are both 404', async () => {
      const auth = await bearer();
      for (const id of [MISSING, 'not-a-uuid']) {
        const response = await http()
          .get(`/api/v1/products/${id}`)
          .set('Authorization', auth);
        expect(response.status).toBe(404);
      }
    });
  });

  describe('createProduct', () => {
    it('creates with 201, Location and defaults, and audits the create', async () => {
      const response = await post(VALID);
      expect(response.status).toBe(201);
      const body = response.body as Record<string, unknown> & { id: string };
      expect(response.headers['location']).toBe(`/api/v1/products/${body.id}`);
      expect(body).toMatchObject({
        sku: 'KB-100',
        description: null,
        stock: 0,
        active: true,
        price_cents: 8990,
      });
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        actorId: ME,
        action: 'create',
        entityType: 'product',
        entityId: body['id'],
      });
      expect(entries[0]!.changes.before).toBeNull();
      expect(entries[0]!.changes.after).toMatchObject({
        sku: 'KB-100',
        price_cents: 8990,
        category_id: CAT,
      });
    });

    it('accepts every optional field, and the limits of price and sku', async () => {
      const response = await post({
        ...VALID,
        sku: 'a.b_c-' + 'x'.repeat(34),
        price_cents: 100_000_000,
        description: 'd'.repeat(2000),
        stock: 7,
        active: false,
      });
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        price_cents: 100_000_000,
        stock: 7,
        active: false,
      });
    });

    it('a duplicate sku, ignoring case, is 409 and nothing is audited', async () => {
      const response = await post({ ...VALID, sku: 'kb-1' });
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({
        type: 'urn:api-reference:problem:conflict',
      });
      expect(repo.products).toHaveLength(2);
      expect(entries).toHaveLength(0);
    });

    it('trims the name before validating and storing it; blank is 422; padded 120 letters pass', async () => {
      const created = await post({
        ...VALID,
        sku: 'KB-300',
        name: '  Mouse\t',
      });
      expect(created.status).toBe(201);
      expect((created.body as { name: string }).name).toBe('Mouse');
      expect(repo.products.at(-1)!.name).toBe('Mouse');
      const blank = await post({ ...VALID, sku: 'KB-301', name: '   ' });
      expect(blank.status).toBe(422);
      expect(errors(blank)).toEqual([
        expect.objectContaining({ field: 'name', code: 'too_short' }),
      ]);
      const long = 'x'.repeat(120);
      const padded = await post({
        ...VALID,
        sku: 'KB-302',
        name: `  ${long}  `,
      });
      expect(padded.status).toBe(201);
      expect((padded.body as { name: string }).name).toBe(long);
      const tooLong = await post({
        ...VALID,
        sku: 'KB-303',
        name: `  ${long}y  `,
      });
      expect(errors(tooLong)).toEqual([
        expect.objectContaining({ field: 'name', code: 'too_long' }),
      ]);
    });

    it('a unique-index violation from a racing create is 409 too', async () => {
      repo.insertError = Object.assign(new Error('dup'), { code: 'P2002' });
      const response = await post(VALID);
      expect(response.status).toBe(409);
      expect(entries).toHaveLength(0);
    });

    it('a well-formed category_id that does not exist is 422 unknown_reference', async () => {
      const response = await post({ ...VALID, category_id: MISSING });
      expect(response.status).toBe(422);
      expect(errors(response)).toEqual([
        expect.objectContaining({
          field: 'category_id',
          code: 'unknown_reference',
        }),
      ]);
      expect(repo.products).toHaveLength(2);
      expect(entries).toHaveLength(0);
    });

    it('a category deleted during the create (foreign key) is 422 unknown_reference', async () => {
      repo.insertError = Object.assign(new Error('fk'), { code: 'P2003' });
      const response = await post(VALID);
      expect(response.status).toBe(422);
      expect(errors(response)).toEqual([
        expect.objectContaining({ code: 'unknown_reference' }),
      ]);
    });

    it('the unknown category wins over nothing else: sku conflict is not reported first', async () => {
      const response = await post({
        ...VALID,
        sku: 'KB-1',
        category_id: MISSING,
      });
      expect(response.status).toBe(422);
    });

    it.each([
      [{}, ['sku', 'name', 'price_cents', 'category_id'], 'required'],
      [{ ...VALID, sku: 'ab' }, ['sku'], 'too_short'],
      [{ ...VALID, sku: 'x'.repeat(41) }, ['sku'], 'too_long'],
      [{ ...VALID, sku: 'bad sku!' }, ['sku'], 'invalid_format'],
      [{ ...VALID, name: '' }, ['name'], 'too_short'],
      [{ ...VALID, name: 'x'.repeat(121) }, ['name'], 'too_long'],
      [
        { ...VALID, description: 'x'.repeat(2001) },
        ['description'],
        'too_long',
      ],
      [{ ...VALID, price_cents: '100' }, ['price_cents'], 'invalid_format'],
      [{ ...VALID, price_cents: 10.5 }, ['price_cents'], 'invalid_format'],
      [{ ...VALID, price_cents: -1 }, ['price_cents'], 'out_of_range'],
      [{ ...VALID, price_cents: 100_000_001 }, ['price_cents'], 'out_of_range'],
      [{ ...VALID, category_id: 'nope' }, ['category_id'], 'invalid_format'],
      [{ ...VALID, stock: -1 }, ['stock'], 'out_of_range'],
      [{ ...VALID, stock: 1.5 }, ['stock'], 'invalid_format'],
      [{ ...VALID, active: 'yes' }, ['active'], 'invalid_format'],
      [{ ...VALID, id: MISSING }, ['id'], 'unknown_field'],
    ])('invalid body %j is 422 on %j with %s', async (body, fields, code) => {
      const response = await post(body);
      expect(response.status).toBe(422);
      expect(
        errors(response)
          ?.map((e) => e.field)
          .sort(),
      ).toEqual([...fields].sort());
      expect(errors(response)!.every((e) => e.code === code)).toBe(true);
      expect(entries).toHaveLength(0);
    });

    it('a null description is accepted; a null name is required', async () => {
      expect((await post({ ...VALID, description: null })).status).toBe(201);
      const response = await post({ ...VALID, sku: 'KB-200', name: null });
      expect(errors(response)).toEqual([
        expect.objectContaining({ field: 'name', code: 'required' }),
      ]);
    });

    it('a malformed JSON body is 400', async () => {
      const response = await http()
        .post('/api/v1/products')
        .set('Authorization', await bearer())
        .set('Content-Type', 'application/json')
        .send('{"sku":');
      expect(response.status).toBe(400);
    });
  });

  describe('updateProduct', () => {
    it('trims the name on update; blank is 422; padded 120 letters pass', async () => {
      const ok = await patch(P1, { name: '  Trimmed  ' });
      expect(ok.status).toBe(200);
      expect((ok.body as { name: string }).name).toBe('Trimmed');
      expect(repo.products[0]!.name).toBe('Trimmed');
      expect((await patch(P1, { name: ' \t ' })).status).toBe(422);
      const long = 'x'.repeat(120);
      const padded = await patch(P1, { name: ` ${long} ` });
      expect(padded.status).toBe(200);
      expect((padded.body as { name: string }).name).toBe(long);
    });

    it('updates any input field and audits only what changed', async () => {
      const response = await patch(P1, {
        sku: 'KB-9',
        name: 'Renamed',
        description: null,
        price_cents: 2500,
        category_id: CAT2,
        stock: 0,
        active: false,
      });
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        sku: 'KB-9',
        name: 'Renamed',
        description: null,
        price_cents: 2500,
        category_id: CAT2,
        stock: 0,
        active: false,
      });
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        action: 'update',
        entityType: 'product',
        entityId: P1,
      });
      const { before, after } = entries[0]!.changes;
      expect(before).toMatchObject({ sku: 'KB-1', price_cents: 1000 });
      expect(after).toMatchObject({ sku: 'KB-9', price_cents: 2500 });
      expect(Object.keys(before!)).toEqual(Object.keys(after!));
      expect(before).not.toHaveProperty('id');
      expect(before).not.toHaveProperty('created_at');
    });

    it('updated_at moves and created_at stays on every successful PATCH', async () => {
      const response = await patch(P1, { stock: 9 });
      const body = response.body as { created_at: string; updated_at: string };
      expect(body.created_at).toBe('2026-12-01T00:00:00.000Z');
      expect(new Date(body.updated_at).getTime()).toBeGreaterThan(T0.getTime());
    });

    it('fields that are not sent stay as they are', async () => {
      const response = await patch(P1, { name: 'Only name' });
      expect(response.body).toMatchObject({
        name: 'Only name',
        sku: 'KB-1',
        description: 'first',
        price_cents: 1000,
        category_id: CAT,
      });
    });

    it('keeping its own sku (in another case) is allowed', async () => {
      expect((await patch(P1, { sku: 'kb-1' })).status).toBe(200);
    });

    it('taking the sku of another product is 409 and changes nothing', async () => {
      const response = await patch(P1, { sku: 'ms_2' });
      expect(response.status).toBe(409);
      expect(repo.products[0]!.sku).toBe('KB-1');
      expect(entries).toHaveLength(0);
    });

    it('an unknown category is 422 unknown_reference; a foreign key race is too', async () => {
      const unknown = await patch(P1, { category_id: MISSING });
      expect(unknown.status).toBe(422);
      expect(errors(unknown)).toEqual([
        expect.objectContaining({
          field: 'category_id',
          code: 'unknown_reference',
        }),
      ]);
      repo.updateError = Object.assign(new Error('fk'), { code: 'P2003' });
      expect((await patch(P1, { category_id: CAT2 })).status).toBe(422);
      expect(entries).toHaveLength(0);
    });

    it('an empty object is 422 required on body; id and timestamps are unknown fields', async () => {
      const empty = await patch(P1, {});
      expect(errors(empty)).toEqual([
        expect.objectContaining({ field: 'body', code: 'required' }),
      ]);
      const fixed = await patch(P1, {
        id: MISSING,
        created_at: 'x',
        updated_at: 'x',
      });
      expect(fixed.status).toBe(422);
      expect(errors(fixed)!.map((e) => e.code)).toEqual([
        'unknown_field',
        'unknown_field',
        'unknown_field',
      ]);
    });

    it('a bad value is 422', async () => {
      const response = await patch(P1, { price_cents: -5, sku: 'a' });
      expect(response.status).toBe(422);
      expect(
        errors(response)!
          .map((e) => e.field)
          .sort(),
      ).toEqual(['price_cents', 'sku']);
    });

    it('an unknown or malformed id is 404', async () => {
      for (const id of [MISSING, 'nope']) {
        expect((await patch(id, { name: 'x' })).status).toBe(404);
      }
      expect(entries).toHaveLength(0);
    });
  });

  describe('deleteProduct', () => {
    it('deletes with 204 and audits the removed fields', async () => {
      const response = await http()
        .delete(`/api/v1/products/${P2}`)
        .set('Authorization', await bearer());
      expect(response.status).toBe(204);
      expect(repo.products.map((p) => p.id)).toEqual([P1]);
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        action: 'delete',
        entityType: 'product',
        entityId: P2,
      });
      expect(entries[0]!.changes.before).toMatchObject({ sku: 'MS_2' });
      expect(entries[0]!.changes.after).toBeNull();
    });

    it('an unknown or malformed id is 404 and nothing is audited', async () => {
      const auth = await bearer();
      for (const id of [MISSING, 'nope']) {
        const response = await http()
          .delete(`/api/v1/products/${id}`)
          .set('Authorization', auth);
        expect(response.status).toBe(404);
      }
      expect(entries).toHaveLength(0);
    });

    it('requires a token', async () => {
      expect((await http().delete(`/api/v1/products/${P1}`)).status).toBe(401);
    });
  });
});
