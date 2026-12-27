import { type INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../app.setup.js';
import { JwtAuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { ExportController } from './export.controller.js';
import { ExportRepository, type JobRow } from './export.repository.js';
import { ExportService } from './export.service.js';

const SECRET = 'export-secret-export-secret-export-secret-1';
const OWNER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const JOB = '9d3e4b71-2c58-4a0f-b6e3-1f7a8c5d2e44';
const CATEGORY = '5a1c7e92-0b3d-4f6a-8e21-9c4d7b3a6f10';

const job = (over: Partial<JobRow> = {}): JobRow => ({
  id: JOB,
  ownerId: OWNER,
  type: 'products_export',
  status: 'pending',
  createdAt: new Date('2026-12-22T10:00:00Z'),
  startedAt: null,
  finishedAt: null,
  error: null,
  result: null,
  ...over,
});

describe('export controller', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const repository = { insert: vi.fn(), findById: vi.fn() };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET })],
      controllers: [ExportController],
      providers: [
        ExportService,
        { provide: ExportRepository, useValue: repository },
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
  const bearer = async (sub: string, role = 'user') =>
    `Bearer ${await jwt.signAsync({ sub, role }, { expiresIn: 60 })}`;

  it('createProductExport: 202 with the pending job and Location', async () => {
    repository.insert.mockResolvedValue(job());
    const response = await http()
      .post('/api/v1/products/exports')
      .set('Authorization', await bearer(OWNER))
      .send({ category_id: CATEGORY, active: true });
    expect(response.status).toBe(202);
    expect(response.headers['location']).toBe(`/api/v1/jobs/${JOB}`);
    expect(response.body).toEqual({
      id: JOB,
      type: 'products_export',
      status: 'pending',
      created_at: '2026-12-22T10:00:00.000Z',
      started_at: null,
      finished_at: null,
      error: null,
      result_url: null,
    });
    expect(repository.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerId: OWNER,
        categoryId: CATEGORY,
        active: true,
      }),
    );
  });

  it('createProductExport: an empty or absent body is {}', async () => {
    repository.insert.mockResolvedValue(job());
    const response = await http()
      .post('/api/v1/products/exports')
      .set('Authorization', await bearer(OWNER));
    expect(response.status).toBe(202);
    expect(repository.insert).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: null, active: null }),
    );
  });

  it('createProductExport: 401 without token, 422 on bad filters and unknown fields', async () => {
    expect((await http().post('/api/v1/products/exports')).status).toBe(401);
    const response = await http()
      .post('/api/v1/products/exports')
      .set('Authorization', await bearer(OWNER))
      .send({ category_id: 'nope', active: 'yes', extra: 1 });
    expect(response.status).toBe(422);
    expect(repository.insert).not.toHaveBeenCalled();
  });

  it('getJob: the owner and an admin see it, with result_url once succeeded', async () => {
    repository.findById.mockResolvedValue(
      job({ status: 'succeeded', result: 'x' }),
    );
    for (const auth of [await bearer(OWNER), await bearer(OTHER, 'admin')]) {
      const response = await http()
        .get(`/api/v1/jobs/${JOB}`)
        .set('Authorization', auth);
      expect(response.status).toBe(200);
      expect(response.body.result_url).toBe(`/api/v1/jobs/${JOB}/result`);
    }
  });

  it('getJob and getJobResult: another user gets 404, as for an unknown job', async () => {
    repository.findById.mockResolvedValue(
      job({ status: 'succeeded', result: 'x' }),
    );
    const other = await bearer(OTHER);
    for (const path of [`/api/v1/jobs/${JOB}`, `/api/v1/jobs/${JOB}/result`]) {
      expect((await http().get(path).set('Authorization', other)).status).toBe(
        404,
      );
    }
    repository.findById.mockResolvedValue(null);
    expect(
      (
        await http()
          .get(`/api/v1/jobs/${JOB}`)
          .set('Authorization', await bearer(OWNER))
      ).status,
    ).toBe(404);
    expect(
      (
        await http()
          .get('/api/v1/jobs/not-a-uuid')
          .set('Authorization', await bearer(OWNER))
      ).status,
    ).toBe(404);
  });

  it('getJobResult: 409 until succeeded', async () => {
    for (const status of ['pending', 'running', 'failed']) {
      repository.findById.mockResolvedValue(job({ status }));
      const response = await http()
        .get(`/api/v1/jobs/${JOB}/result`)
        .set('Authorization', await bearer(OWNER));
      expect(response.status).toBe(409);
    }
  });

  it('getJobResult: 200 text/csv with the attachment name once succeeded', async () => {
    const csv = 'id,sku\r\n';
    repository.findById.mockResolvedValue(
      job({ status: 'succeeded', result: csv }),
    );
    const response = await http()
      .get(`/api/v1/jobs/${JOB}/result`)
      .set('Authorization', await bearer(OWNER));
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(response.headers['content-disposition']).toBe(
      `attachment; filename="products-${JOB}.csv"`,
    );
    expect(response.text).toBe(csv);
  });
});
