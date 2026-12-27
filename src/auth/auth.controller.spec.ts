import { Controller, Get, type INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../app.setup.js';
import { HealthModule } from '../health/health.module.js';
import { JwtAuthGuard } from './auth.guard.js';
import { AuthController } from './auth.controller.js';
import { AuthRepository } from './auth.repository.js';
import { AuthService, hashPassword } from './auth.service.js';
import { SETTINGS } from '../common/settings.js';
import { UnauthorizedException } from '@nestjs/common';

const SECRET = 'controller-secret-controller-secret-0123';
const pair = {
  access_token: 'a.b.c',
  refresh_token: 'r'.repeat(43),
  token_type: 'Bearer',
  expires_in: 900,
};

@Controller('probe')
class ProbeController {
  @Get()
  probe(): { ok: true } {
    return { ok: true };
  }
}

describe('auth controller', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const service = {
    login: vi.fn(),
    refresh: vi.fn(),
    logout: vi.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET }), HealthModule],
      controllers: [AuthController, ProbeController],
      providers: [
        { provide: AuthService, useValue: service },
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
    vi.resetAllMocks();
  });

  const http = () => request(app.getHttpServer());
  const token = (options: object = {}, secret = SECRET) =>
    jwt.signAsync({ sub: 'u1', role: 'user' }, { secret, ...options });

  it('login returns both tokens', async () => {
    service.login.mockResolvedValue(pair);
    const response = await http()
      .post('/api/v1/auth/login')
      .send({ email: 'a@example.com', password: 'secret' });
    expect(response.status).toBe(200);
    expect(response.body).toEqual(pair);
    expect(service.login).toHaveBeenCalledWith('a@example.com', 'secret');
  });

  it('a failed login is a 401 problem with WWW-Authenticate: Bearer', async () => {
    service.login.mockRejectedValue(
      new UnauthorizedException('Invalid credentials.'),
    );
    const response = await http()
      .post('/api/v1/auth/login')
      .send({ email: 'a@example.com', password: 'bad' });
    expect(response.status).toBe(401);
    expect(response.headers['www-authenticate']).toBe('Bearer');
    expect(response.headers['content-type']).toMatch(
      /application\/problem\+json/,
    );
    expect(response.body).toMatchObject({
      type: 'urn:api-reference:problem:unauthorized',
      status: 401,
    });
  });

  it('answers U+0000 in an auth body with 422 invalid_format on that field, never 500', async () => {
    const bearer = `Bearer ${await token()}`;
    const cases: [string, string, object, string][] = [
      [
        '/api/v1/auth/login',
        '',
        { email: 'a@example.com', password: 'pa\u0000ss' },
        'password',
      ],
      [
        '/api/v1/auth/refresh',
        '',
        { refresh_token: 'a\u0000b' },
        'refresh_token',
      ],
      [
        '/api/v1/auth/logout',
        bearer,
        { refresh_token: 'a\u0000b' },
        'refresh_token',
      ],
    ];
    for (const [url, authorization, body, field] of cases) {
      const response = await http()
        .post(url)
        .set(authorization === '' ? {} : { Authorization: authorization })
        .send(body);
      expect(response.status, url).toBe(422);
      expect(response.body.errors, url).toMatchObject([
        { field, code: 'invalid_format' },
      ]);
    }
    expect(service.login).not.toHaveBeenCalled();
    expect(service.refresh).not.toHaveBeenCalled();
    expect(service.logout).not.toHaveBeenCalled();
  });

  it('login validates the body', async () => {
    const response = await http()
      .post('/api/v1/auth/login')
      .send({ email: 'not-an-email' });
    expect(response.status).toBe(422);
    expect(response.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'email', code: 'invalid_format' }),
        expect.objectContaining({ field: 'password', code: 'required' }),
      ]),
    );
  });

  it('refresh is public and returns a new pair', async () => {
    service.refresh.mockResolvedValue(pair);
    const response = await http()
      .post('/api/v1/auth/refresh')
      .send({ refresh_token: 'abc' });
    expect(response.status).toBe(200);
    expect(response.body).toEqual(pair);
    expect(service.refresh).toHaveBeenCalledWith('abc');
  });

  it('health is public', async () => {
    expect((await http().get('/api/v1/health')).status).toBe(200);
  });

  it('every other route needs a token, including logout', async () => {
    for (const response of [
      await http().post('/api/v1/auth/logout').send({ refresh_token: 'abc' }),
      await http().get('/api/v1/probe'),
    ]) {
      expect(response.status).toBe(401);
      expect(response.headers['www-authenticate']).toBe('Bearer');
    }
    expect(service.logout).not.toHaveBeenCalled();
  });

  it('rejects malformed, expired, wrongly signed and unsigned tokens', async () => {
    const bad = [
      'Bearer garbage',
      `Bearer ${await token({ expiresIn: -10 })}`,
      `Bearer ${await token({}, 'another-secret-another-secret-another-0')}`,
      `Bearer ${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from('{"sub":"u1","role":"admin"}').toString('base64url')}.`,
      `Basic ${await token()}`,
    ];
    for (const authorization of bad) {
      const response = await http()
        .get('/api/v1/probe')
        .set('Authorization', authorization);
      expect(response.status).toBe(401);
      expect(response.headers['www-authenticate']).toBe('Bearer');
    }
  });

  it('logout with a valid token revokes and answers 204', async () => {
    service.logout.mockResolvedValue(undefined);
    const response = await http()
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${await token({ expiresIn: 60 })}`)
      .send({ refresh_token: 'abc' });
    expect(response.status).toBe(204);
    expect(service.logout).toHaveBeenCalledWith('abc');
  });

  it('logout validates the body', async () => {
    const response = await http()
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${await token({ expiresIn: 60 })}`)
      .send({});
    expect(response.status).toBe(422);
  });
});

describe('auth controller: login failures over HTTP', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const hash = await hashPassword('correct-password');
    const users = [
      {
        id: 'u1',
        email: 'user@example.com',
        passwordHash: hash,
        role: 'user',
        active: true,
      },
      {
        id: 'u2',
        email: 'off@example.com',
        passwordHash: hash,
        role: 'user',
        active: false,
      },
    ];
    const repository = {
      findUserByEmail: (email: string) =>
        Promise.resolve(
          users.find((u) => u.email === email.toLowerCase()) ?? null,
        ),
      insertRefreshToken: () => Promise.resolve(),
    };
    const settings = {
      databaseUrl: 'x',
      jwtSecret: SECRET,
      accessTokenTtlSeconds: 900,
      refreshTokenTtlSeconds: 3600,
      adminEmail: 'a@b.c',
      adminPassword: 'p',
    };
    const module = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET })],
      controllers: [AuthController],
      providers: [
        AuthService,
        { provide: AuthRepository, useValue: repository },
        { provide: SETTINGS, useValue: settings },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
      ],
    }).compile();
    app = module.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('unknown, wrong-password and inactive logins give an identical 401 response', async () => {
    const attempts = [
      { email: 'nobody@example.com', password: 'correct-password' },
      { email: 'user@example.com', password: 'wrong' },
      { email: 'off@example.com', password: 'correct-password' },
    ];
    const responses = [];
    for (const body of attempts) {
      responses.push(
        await request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .send(body),
      );
    }
    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(response.headers['www-authenticate']).toBe('Bearer');
    }
    const [first, ...rest] = responses;
    for (const response of rest) {
      expect(response.status).toBe(first!.status);
      expect(response.headers['www-authenticate']).toBe(
        first!.headers['www-authenticate'],
      );
      expect(response.headers['content-type']).toBe(
        first!.headers['content-type'],
      );
      expect(response.body).toEqual(first!.body);
      expect(response.text).toBe(first!.text);
    }
  });
});
