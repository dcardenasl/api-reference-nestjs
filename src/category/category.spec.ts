import { type INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../app.setup.js';
import { AuditService } from '../audit/audit.service.js';
import { JwtAuthGuard } from '../auth/auth.guard.js';
import { CategoryController } from './category.controller.js';
import type {
  CategoryPatch,
  CategoryRow,
  CategoryTx,
} from './category.repository.js';
import { CategoryRepository } from './category.repository.js';
import { CategoryService } from './category.service.js';

const SECRET = 'category-secret-category-secret-0123456789';
const ME = '11111111-1111-4111-8111-111111111111';
const MISSING = '99999999-9999-4999-8999-999999999999';
const T0 = new Date('2026-12-01T00:00:00Z');

/** In-memory repository; a transaction restores the state when its work throws. */
class FakeRepository {
  categories: CategoryRow[] = [];
  productsOf = new Set<string>();
  lastList: unknown;
  lockModes: string[] = [];
  /** Error raised by the next insert/remove, to stand for a race the checks cannot see. */
  insertError: unknown;
  removeError: unknown;

  findById(id: string) {
    return Promise.resolve(this.categories.find((c) => c.id === id) ?? null);
  }

  list(input: unknown) {
    this.lastList = input;
    return Promise.resolve({
      rows: this.categories,
      total: this.categories.length,
    });
  }

  async transaction<T>(work: (tx: CategoryTx) => Promise<T>): Promise<T> {
    const saved = this.categories.map((c) => ({ ...c }));
    try {
      return await work(this.tx());
    } catch (error) {
      this.categories = saved;
      throw error;
    }
  }

  private tx(): CategoryTx {
    return {
      client: {} as CategoryTx['client'],
      lock: (id, mode) => {
        this.lockModes.push(mode);
        const found = this.categories.find((c) => c.id === id);
        return Promise.resolve(found ? { ...found } : null);
      },
      nameTaken: (name, exceptId) =>
        Promise.resolve(
          this.categories.some(
            (c) =>
              c.name.toLowerCase() === name.toLowerCase() && c.id !== exceptId,
          ),
        ),
      hasProducts: (id) => Promise.resolve(this.productsOf.has(id)),
      insert: (input) => {
        if (this.insertError) return Promise.reject(this.insertError);
        const created = { ...input, createdAt: T0, updatedAt: T0 };
        this.categories.push(created);
        return Promise.resolve({ ...created });
      },
      update: (id: string, patch: CategoryPatch, at: Date) => {
        const found = this.categories.find((c) => c.id === id)!;
        Object.assign(found, patch, { updatedAt: at });
        return Promise.resolve({ ...found });
      },
      remove: (id) => {
        if (this.removeError) return Promise.reject(this.removeError);
        this.categories = this.categories.filter((c) => c.id !== id);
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
  changes: { before: Record<string, unknown> | null; after: unknown };
}

function category(id: string, name: string, description: string | null = null) {
  return { id, name, description, createdAt: T0, updatedAt: T0 };
}

const KEYBOARDS = '5a1c7e92-0b3d-4f6a-8e21-9c4d7b3a6f10';
const MICE = '6b2d8fa3-1c4e-4a7b-9f32-ad5e8c4b7a21';

describe('category operations', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let repo: FakeRepository;
  let entries: Entry[];

  beforeAll(async () => {
    repo = new FakeRepository();
    const module = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET })],
      controllers: [CategoryController],
      providers: [
        CategoryService,
        { provide: CategoryRepository, useValue: repo },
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
    repo.categories = [
      category(KEYBOARDS, 'Keyboards', 'Mechanical keyboards'),
      category(MICE, 'Mice'),
    ];
    repo.productsOf = new Set();
    repo.lockModes = [];
    repo.insertError = undefined;
    repo.removeError = undefined;
  });

  const http = () => request(app.getHttpServer());
  const bearer = async (role = 'user') =>
    `Bearer ${await jwt.signAsync({ sub: ME, role }, { expiresIn: 60 })}`;
  const errors = (response: request.Response) =>
    (response.body as { errors?: { field: string; code: string }[] }).errors;

  describe('listCategories', () => {
    it('answers the envelope and passes the default sort `name` ascending', async () => {
      const response = await http()
        .get('/api/v1/categories')
        .set('Authorization', await bearer());
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        meta: { page: 1, per_page: 20, total: 2, total_pages: 1 },
        links: { self: '/api/v1/categories?page=1&per_page=20', prev: null },
      });
      expect(repo.lastList).toMatchObject({
        sortField: 'name',
        direction: 'asc',
        offset: 0,
        limit: 20,
      });
    });

    it('passes q, descending sort and paging; keeps them in the links', async () => {
      const response = await http()
        .get(
          '/api/v1/categories?q=%20key%20&sort=-created_at&page=2&per_page=1',
        )
        .set('Authorization', await bearer('admin'));
      expect(response.status).toBe(200);
      expect(repo.lastList).toEqual({
        q: 'key',
        sortField: 'created_at',
        direction: 'desc',
        offset: 1,
        limit: 1,
      });
      expect(
        (response.body as { links: { self: string } }).links.self,
      ).toContain('sort=-created_at');
    });

    it('rejects a sort that is not allowed with 422 on `sort`', async () => {
      const response = await http()
        .get('/api/v1/categories?sort=description')
        .set('Authorization', await bearer());
      expect(response.status).toBe(422);
      expect(errors(response)).toEqual([
        expect.objectContaining({ field: 'sort', code: 'invalid_value' }),
      ]);
    });

    it('requires a token', async () => {
      expect((await http().get('/api/v1/categories')).status).toBe(401);
    });
  });

  describe('getCategory', () => {
    it('returns one category; a plain user may read', async () => {
      const response = await http()
        .get(`/api/v1/categories/${KEYBOARDS}`)
        .set('Authorization', await bearer('user'));
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        id: KEYBOARDS,
        name: 'Keyboards',
        description: 'Mechanical keyboards',
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      });
    });

    it('an unknown id and a malformed id are both 404', async () => {
      const auth = await bearer();
      for (const id of [MISSING, 'not-a-uuid']) {
        const response = await http()
          .get(`/api/v1/categories/${id}`)
          .set('Authorization', auth);
        expect(response.status).toBe(404);
      }
    });
  });

  describe('createCategory', () => {
    it('creates with 201 and Location, and audits the create (any role)', async () => {
      const response = await http()
        .post('/api/v1/categories')
        .set('Authorization', await bearer('user'))
        .send({ name: 'Monitors', description: 'Screens' });
      expect(response.status).toBe(201);
      const body = response.body as { id: string; description: string };
      expect(response.headers['location']).toBe(
        `/api/v1/categories/${body.id}`,
      );
      expect(body.description).toBe('Screens');
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        actorId: ME,
        action: 'create',
        entityType: 'category',
        entityId: body.id,
      });
      expect(entries[0]!.changes.before).toBeNull();
      expect(entries[0]!.changes.after).toMatchObject({ name: 'Monitors' });
    });

    it('description is optional and null by default', async () => {
      const response = await http()
        .post('/api/v1/categories')
        .set('Authorization', await bearer())
        .send({ name: 'Cables' });
      expect(response.status).toBe(201);
      expect(
        (response.body as { description: unknown }).description,
      ).toBeNull();
    });

    it('a duplicate name, ignoring case, is 409 and nothing is audited', async () => {
      const response = await http()
        .post('/api/v1/categories')
        .set('Authorization', await bearer())
        .send({ name: 'KEYBOARDS' });
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({
        type: 'urn:api-reference:problem:conflict',
      });
      expect(repo.categories).toHaveLength(2);
      expect(entries).toHaveLength(0);
    });

    it('trims the name before validating and storing it; blank is 422; a padded duplicate is 409', async () => {
      const auth = await bearer();
      const send = (name: string) =>
        http()
          .post('/api/v1/categories')
          .set('Authorization', auth)
          .send({ name });
      const created = await send('  Monitors \t');
      expect(created.status).toBe(201);
      expect((created.body as { name: string }).name).toBe('Monitors');
      expect(repo.categories.at(-1)!.name).toBe('Monitors');
      const blank = await send('   ');
      expect(blank.status).toBe(422);
      expect(errors(blank)).toEqual([
        expect.objectContaining({ field: 'name', code: 'too_short' }),
      ]);
      const duplicate = await send('  KEYBOARDS  ');
      expect(duplicate.status).toBe(409);
      expect(entries).toHaveLength(1);
    });

    it('a unique-index violation from a racing create is 409 too', async () => {
      repo.insertError = Object.assign(new Error('dup'), { code: 'P2002' });
      const response = await http()
        .post('/api/v1/categories')
        .set('Authorization', await bearer())
        .send({ name: 'Racing' });
      expect(response.status).toBe(409);
      expect(entries).toHaveLength(0);
    });

    it('validates the body: required, length, type, unknown fields', async () => {
      const auth = await bearer();
      const send = (body: unknown) =>
        http()
          .post('/api/v1/categories')
          .set('Authorization', auth)
          .send(body as object);
      const missing = await send({});
      expect(errors(missing)).toEqual([
        expect.objectContaining({ field: 'name', code: 'required' }),
      ]);
      const long = await send({
        name: 'x'.repeat(81),
        description: 'y'.repeat(501),
      });
      expect(errors(long)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'name', code: 'too_long' }),
          expect.objectContaining({ field: 'description', code: 'too_long' }),
        ]),
      );
      expect(errors(await send({ name: '' }))).toEqual([
        expect.objectContaining({ field: 'name', code: 'too_short' }),
      ]);
      expect(errors(await send({ name: 5 }))).toEqual([
        expect.objectContaining({ field: 'name', code: 'invalid_format' }),
      ]);
      expect(errors(await send({ name: 'ok', id: MISSING }))).toEqual([
        expect.objectContaining({ field: 'id', code: 'unknown_field' }),
      ]);
      expect(repo.categories).toHaveLength(2);
    });

    it('a malformed JSON body is 400', async () => {
      const response = await http()
        .post('/api/v1/categories')
        .set('Authorization', await bearer())
        .set('Content-Type', 'application/json')
        .send('{"name":');
      expect(response.status).toBe(400);
    });
  });

  describe('updateCategory', () => {
    it('updates name and description, locks the row, and audits before/after', async () => {
      const response = await http()
        .patch(`/api/v1/categories/${KEYBOARDS}`)
        .set('Authorization', await bearer())
        .send({ name: 'Input devices', description: null });
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        name: 'Input devices',
        description: null,
      });
      expect(repo.lockModes).toEqual(['edit']);
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        action: 'update',
        entityType: 'category',
        entityId: KEYBOARDS,
      });
      expect(entries[0]!.changes.before).toMatchObject({
        name: 'Keyboards',
        description: 'Mechanical keyboards',
      });
      expect(entries[0]!.changes.after).toMatchObject({
        name: 'Input devices',
        description: null,
      });
    });

    it('a field that is not sent stays as it is', async () => {
      const response = await http()
        .patch(`/api/v1/categories/${KEYBOARDS}`)
        .set('Authorization', await bearer())
        .send({ name: 'Keys' });
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        name: 'Keys',
        description: 'Mechanical keyboards',
      });
    });

    it('keeping its own name (even in another case) is allowed', async () => {
      const response = await http()
        .patch(`/api/v1/categories/${KEYBOARDS}`)
        .set('Authorization', await bearer())
        .send({ name: 'keyboards' });
      expect(response.status).toBe(200);
    });

    it('trims the name on update; blank is 422; a padded duplicate is 409', async () => {
      const auth = await bearer();
      const patch = (name: string) =>
        http()
          .patch(`/api/v1/categories/${KEYBOARDS}`)
          .set('Authorization', auth)
          .send({ name });
      const ok = await patch('  Boards  ');
      expect(ok.status).toBe(200);
      expect((ok.body as { name: string }).name).toBe('Boards');
      expect(repo.categories[0]!.name).toBe('Boards');
      expect((await patch('  ')).status).toBe(422);
      expect((await patch('  mice ')).status).toBe(409);
      expect(repo.categories[0]!.name).toBe('Boards');
    });

    it('taking the name of another category is 409 and changes nothing', async () => {
      const response = await http()
        .patch(`/api/v1/categories/${KEYBOARDS}`)
        .set('Authorization', await bearer())
        .send({ name: 'mice' });
      expect(response.status).toBe(409);
      expect(repo.categories[0]!.name).toBe('Keyboards');
      expect(entries).toHaveLength(0);
    });

    it('an empty object is 422 required on body; unknown fields are 422', async () => {
      const auth = await bearer();
      const empty = await http()
        .patch(`/api/v1/categories/${KEYBOARDS}`)
        .set('Authorization', auth)
        .send({});
      expect(empty.status).toBe(422);
      expect(errors(empty)).toEqual([
        expect.objectContaining({ field: 'body', code: 'required' }),
      ]);
      const unknown = await http()
        .patch(`/api/v1/categories/${KEYBOARDS}`)
        .set('Authorization', auth)
        .send({ created_at: '2026-01-01T00:00:00Z' });
      expect(errors(unknown)).toEqual([
        expect.objectContaining({ field: 'created_at', code: 'unknown_field' }),
      ]);
    });

    it('an unknown or malformed id is 404', async () => {
      const auth = await bearer();
      for (const id of [MISSING, 'nope']) {
        const response = await http()
          .patch(`/api/v1/categories/${id}`)
          .set('Authorization', auth)
          .send({ name: 'x' });
        expect(response.status).toBe(404);
      }
      expect(entries).toHaveLength(0);
    });
  });

  describe('deleteCategory', () => {
    it('deletes with 204, locks for delete, and audits the removed fields', async () => {
      const response = await http()
        .delete(`/api/v1/categories/${MICE}`)
        .set('Authorization', await bearer());
      expect(response.status).toBe(204);
      expect(repo.categories.map((c) => c.id)).toEqual([KEYBOARDS]);
      expect(repo.lockModes).toEqual(['delete']);
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        action: 'delete',
        entityType: 'category',
        entityId: MICE,
      });
      expect(entries[0]!.changes.before).toMatchObject({ name: 'Mice' });
      expect(entries[0]!.changes.after).toBeNull();
    });

    it('a category with products is 409, still exists, and is not audited', async () => {
      repo.productsOf.add(KEYBOARDS);
      const response = await http()
        .delete(`/api/v1/categories/${KEYBOARDS}`)
        .set('Authorization', await bearer());
      expect(response.status).toBe(409);
      expect(repo.categories).toHaveLength(2);
      expect(entries).toHaveLength(0);
    });

    it('a foreign key violation from a racing product insert is 409 too', async () => {
      repo.removeError = Object.assign(new Error('fk'), { code: 'P2003' });
      const response = await http()
        .delete(`/api/v1/categories/${MICE}`)
        .set('Authorization', await bearer());
      expect(response.status).toBe(409);
      expect(entries).toHaveLength(0);
    });

    it('an unknown or malformed id is 404', async () => {
      const auth = await bearer();
      for (const id of [MISSING, 'nope']) {
        const response = await http()
          .delete(`/api/v1/categories/${id}`)
          .set('Authorization', auth);
        expect(response.status).toBe(404);
      }
    });
  });
});
