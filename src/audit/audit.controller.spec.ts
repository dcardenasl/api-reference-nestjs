import { type INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../app.setup.js';
import { JwtAuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { AuditController } from './audit.controller.js';
import { AuditService } from './audit.service.js';

const SECRET = 'audit-secret-audit-secret-audit-secret-01';
const ID = '9d3e4b71-2c58-4a0f-b6e3-1f7a8c5d2e44';

describe('audit controller', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const service = { list: vi.fn(), get: vi.fn(), recordCreate: vi.fn() };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET })],
      controllers: [AuditController],
      providers: [
        { provide: AuditService, useValue: service },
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
  const bearer = async (role: string) =>
    `Bearer ${await jwt.signAsync({ sub: 'u1', role }, { expiresIn: 60 })}`;

  it('listAuditEntries: admin gets the page and the raw query reaches the service', async () => {
    const page = {
      data: [],
      meta: { page: 1, per_page: 20, total: 0, total_pages: 0 },
      links: {},
    };
    service.list.mockResolvedValue(page);
    const response = await http()
      .get(
        '/api/v1/audit-entries?action=update&sort=occurred_at&from=2026-12-01T00:00:00Z',
      )
      .set('Authorization', await bearer('admin'));
    expect(response.status).toBe(200);
    expect(response.body).toEqual(page);
    expect(service.list).toHaveBeenCalledWith({
      action: 'update',
      sort: 'occurred_at',
      from: '2026-12-01T00:00:00Z',
    });
  });

  it('getAuditEntry: admin gets the entry', async () => {
    service.get.mockResolvedValue({ id: ID });
    const response = await http()
      .get(`/api/v1/audit-entries/${ID}`)
      .set('Authorization', await bearer('admin'));
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id: ID });
    expect(service.get).toHaveBeenCalledWith(ID);
  });

  it('a user gets 403 on both reads, without reaching the service', async () => {
    for (const path of [
      '/api/v1/audit-entries',
      `/api/v1/audit-entries/${ID}`,
    ]) {
      const response = await http()
        .get(path)
        .set('Authorization', await bearer('user'));
      expect(response.status).toBe(403);
      expect(response.headers['content-type']).toMatch(
        /application\/problem\+json/,
      );
      expect(response.body).toMatchObject({
        type: 'urn:api-reference:problem:forbidden',
        status: 403,
      });
    }
    expect(service.list).not.toHaveBeenCalled();
    expect(service.get).not.toHaveBeenCalled();
  });

  it('no token is a 401 with WWW-Authenticate', async () => {
    const response = await http().get('/api/v1/audit-entries');
    expect(response.status).toBe(401);
    expect(response.headers['www-authenticate']).toBe('Bearer');
  });

  it('exposes no write routes, even for an admin', async () => {
    const authorization = await bearer('admin');
    for (const path of [
      '/api/v1/audit-entries',
      `/api/v1/audit-entries/${ID}`,
    ]) {
      for (const method of ['post', 'put', 'patch', 'delete'] as const) {
        const response = await http()
          [method](path)
          .set('Authorization', authorization)
          .send({});
        expect(response.status).toBe(404);
      }
    }
  });
});
