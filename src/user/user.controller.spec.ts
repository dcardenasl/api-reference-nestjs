import { type INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../app.setup.js';
import { JwtAuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { UserController } from './user.controller.js';
import { UserService } from './user.service.js';

const SECRET = 'user-secret-user-secret-user-secret-0123';
const ID = '9d3e4b71-2c58-4a0f-b6e3-1f7a8c5d2e44';
const ME = '11111111-1111-4111-8111-111111111111';

describe('user controller', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const service = {
    list: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    me: vi.fn(),
    updateMe: vi.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET })],
      controllers: [UserController],
      providers: [
        { provide: UserService, useValue: service },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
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
    vi.resetAllMocks();
  });

  const http = () => request(app.getHttpServer());
  const bearer = async (role: string, sub = ME) =>
    `Bearer ${await jwt.signAsync({ sub, role }, { expiresIn: 60 })}`;
  const problem = (response: request.Response) =>
    response.body as {
      status: number;
      errors?: { field: string; code: string }[];
    };

  describe('users/me', () => {
    it('getCurrentUser: any role reads its own profile, and `me` is not taken as an id', async () => {
      service.me.mockResolvedValue({ id: ME });
      const response = await http()
        .get('/api/v1/users/me')
        .set('Authorization', await bearer('user'));
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ id: ME });
      expect(service.me).toHaveBeenCalledWith(ME);
      expect(service.get).not.toHaveBeenCalled();
    });

    it('updateCurrentUser: the body reaches the service with the caller id', async () => {
      service.updateMe.mockResolvedValue({ id: ME, name: 'Ana' });
      const response = await http()
        .patch('/api/v1/users/me')
        .set('Authorization', await bearer('user'))
        .send({
          name: 'Ana',
          current_password: 'old-password-1',
          new_password: 'new-password-123',
        });
      expect(response.status).toBe(200);
      expect(service.updateMe).toHaveBeenCalledWith(
        ME,
        expect.objectContaining({
          name: 'Ana',
          current_password: 'old-password-1',
          new_password: 'new-password-123',
        }),
      );
      expect(service.update).not.toHaveBeenCalled();
    });

    it.each(['role', 'email', 'active'])(
      '%s is an unknown field: 422 unknown_field, nothing is updated',
      async (field) => {
        const response = await http()
          .patch('/api/v1/users/me')
          .set('Authorization', await bearer('admin'))
          .send({ name: 'Ana', [field]: field === 'active' ? false : 'x' });
        expect(response.status).toBe(422);
        expect(problem(response).errors).toEqual([
          expect.objectContaining({ field, code: 'unknown_field' }),
        ]);
        expect(service.updateMe).not.toHaveBeenCalled();
      },
    );

    it('an empty object is 422 required on body; a bad value is 422', async () => {
      const auth = await bearer('user');
      const empty = await http()
        .patch('/api/v1/users/me')
        .set('Authorization', auth)
        .send({});
      expect(empty.status).toBe(422);
      expect(problem(empty).errors).toEqual([
        expect.objectContaining({ field: 'body', code: 'required' }),
      ]);
      const short = await http()
        .patch('/api/v1/users/me')
        .set('Authorization', auth)
        .send({ new_password: 'short', name: '   ' });
      expect(short.status).toBe(422);
      expect(
        problem(short)
          .errors?.map((e) => e.field)
          .sort(),
      ).toEqual(['name', 'new_password']);
      expect(service.updateMe).not.toHaveBeenCalled();
    });

    it('requires authentication', async () => {
      expect((await http().get('/api/v1/users/me')).status).toBe(401);
      const response = await http()
        .patch('/api/v1/users/me')
        .send({ name: 'x' });
      expect(response.status).toBe(401);
    });
  });

  describe('admin routes', () => {
    it('a user gets 403 on every admin route, without reaching the service', async () => {
      const auth = await bearer('user');
      const calls = [
        http().get('/api/v1/users'),
        http().post('/api/v1/users').send({}),
        http().get(`/api/v1/users/${ID}`),
        http().patch(`/api/v1/users/${ID}`).send({ name: 'x' }),
        http().delete(`/api/v1/users/${ID}`),
      ];
      for (const call of calls) {
        const response = await call.set('Authorization', auth);
        expect(response.status).toBe(403);
      }
      for (const fn of [
        service.list,
        service.get,
        service.create,
        service.update,
        service.remove,
      ]) {
        expect(fn).not.toHaveBeenCalled();
      }
    });

    it('without a token every admin route is 401', async () => {
      expect((await http().get('/api/v1/users')).status).toBe(401);
      expect((await http().delete(`/api/v1/users/${ID}`)).status).toBe(401);
    });

    it('listUsers passes the raw query to the service', async () => {
      service.list.mockResolvedValue({ data: [] });
      const response = await http()
        .get('/api/v1/users?role=admin&active=true&q=ana&sort=-email')
        .set('Authorization', await bearer('admin'));
      expect(response.status).toBe(200);
      expect(service.list).toHaveBeenCalledWith({
        role: 'admin',
        active: 'true',
        q: 'ana',
        sort: '-email',
      });
    });

    it('createUser: 201 with Location; the actor is the caller', async () => {
      service.create.mockResolvedValue({ id: ID });
      const response = await http()
        .post('/api/v1/users')
        .set('Authorization', await bearer('admin'))
        .send({
          email: 'ana@example.com',
          name: 'Ana',
          password: 'a-very-long-password',
        });
      expect(response.status).toBe(201);
      expect(response.headers['location']).toBe(`/api/v1/users/${ID}`);
      expect(service.create).toHaveBeenCalledWith(ME, expect.any(Object));
    });

    it.each([
      [
        'blank email',
        { email: '', name: 'A', password: 'a-very-long-password' },
        'email',
      ],
      [
        'spaces as email',
        { email: '   ', name: 'A', password: 'a-very-long-password' },
        'email',
      ],
      [
        'blank name',
        {
          email: 'a@example.com',
          name: '  ',
          password: 'a-very-long-password',
        },
        'name',
      ],
      [
        'short password',
        { email: 'a@example.com', name: 'A', password: 'short' },
        'password',
      ],
      [
        'bad role',
        {
          email: 'a@example.com',
          name: 'A',
          password: 'a-very-long-password',
          role: 'root',
        },
        'role',
      ],
    ])('createUser: %s is 422', async (_name, body, field) => {
      const response = await http()
        .post('/api/v1/users')
        .set('Authorization', await bearer('admin'))
        .send(body);
      expect(response.status).toBe(422);
      expect(problem(response).errors?.[0]?.field).toBe(field);
      expect(service.create).not.toHaveBeenCalled();
    });

    it('updateUser: a blank email is 422; an unknown field is 422; an empty body is 422', async () => {
      const auth = await bearer('admin');
      const send = (body: object) =>
        http()
          .patch(`/api/v1/users/${ID}`)
          .set('Authorization', auth)
          .send(body);
      expect((await send({ email: '' })).status).toBe(422);
      expect((await send({ email: '  ' })).status).toBe(422);
      const unknown = await send({ nope: 1 });
      expect(problem(unknown).errors).toEqual([
        expect.objectContaining({ field: 'nope', code: 'unknown_field' }),
      ]);
      expect((await send({})).status).toBe(422);
      expect(service.update).not.toHaveBeenCalled();
    });

    it('updateUser and deleteUser pass the actor and the id', async () => {
      service.update.mockResolvedValue({ id: ID });
      service.remove.mockResolvedValue(undefined);
      const auth = await bearer('admin');
      const patch = await http()
        .patch(`/api/v1/users/${ID}`)
        .set('Authorization', auth)
        .send({ role: 'user', active: false });
      expect(patch.status).toBe(200);
      expect(service.update).toHaveBeenCalledWith(
        ME,
        ID,
        expect.objectContaining({ role: 'user', active: false }),
      );
      const del = await http()
        .delete(`/api/v1/users/${ID}`)
        .set('Authorization', auth);
      expect(del.status).toBe(204);
      expect(service.remove).toHaveBeenCalledWith(ME, ID);
    });

    it('an id that is not a UUID is 404 on get, update and delete', async () => {
      const auth = await bearer('admin');
      expect(
        (await http().get('/api/v1/users/nope').set('Authorization', auth))
          .status,
      ).toBe(404);
      expect(
        (
          await http()
            .patch('/api/v1/users/nope')
            .set('Authorization', auth)
            .send({ name: 'x' })
        ).status,
      ).toBe(404);
      expect(
        (await http().delete('/api/v1/users/nope').set('Authorization', auth))
          .status,
      ).toBe(404);
    });
  });
});
