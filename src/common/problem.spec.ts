import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  type INestApplication,
  Param,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { IsString } from 'class-validator';
import request from 'supertest';
import { createTestApp } from '../../test/support/http.js';
import { ValidationException } from './problem.js';
import { UuidParamPipe } from './validation.js';

class NameDto {
  @IsString()
  name!: string;
}

@Controller('things')
class ThingsController {
  @Get('boom')
  boom(): never {
    throw new Error(
      'relation "users" does not exist at /srv/app/src/secret.ts:10',
    );
  }

  @Get('conflict')
  conflict(): never {
    throw new ConflictException('Duplicate name.');
  }

  @Get('forbidden')
  forbidden(): never {
    throw new ForbiddenException();
  }

  @Get('unauthorized')
  unauthorized(): never {
    throw new UnauthorizedException();
  }

  @Get('unknown-reference')
  unknownReference(): never {
    throw new ValidationException([
      {
        field: 'category_id',
        code: 'unknown_reference',
        message: 'Unknown category.',
      },
    ]);
  }

  @Get(':id')
  one(@Param('id', UuidParamPipe) id: string): { id: string } {
    return { id };
  }

  @Post()
  create(@Body() body: NameDto): NameDto {
    return body;
  }
}

describe('Problem Details (A.2)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp([ThingsController]);
  });

  afterAll(async () => {
    await app.close();
  });

  const server = () => request(app.getHttpServer());

  it('answers a malformed JSON body with 400 application/problem+json', async () => {
    const response = await server()
      .post('/api/v1/things')
      .set('Content-Type', 'application/json')
      .send('{"name": ');
    expect(response.status).toBe(400);
    expect(response.headers['content-type']).toMatch(
      /^application\/problem\+json/,
    );
    expect(response.body).toMatchObject({
      type: 'urn:api-reference:problem:bad-request',
      title: 'Bad Request',
      status: 400,
    });
    expect(response.body.errors).toBeUndefined();
  });

  it('answers a body that is not a JSON object with 400', async () => {
    const array = await server().post('/api/v1/things').send([1, 2]);
    expect(array.status).toBe(400);
    const text = await server()
      .post('/api/v1/things')
      .set('Content-Type', 'application/json')
      .send('"text"');
    expect(text.status).toBe(400);
    expect(text.headers['content-type']).toMatch(/^application\/problem\+json/);
  });

  it('answers a Content-Type other than JSON with 400', async () => {
    const plain = await server()
      .post('/api/v1/things')
      .set('Content-Type', 'text/plain')
      .send('{"name":"x"}');
    expect(plain.status).toBe(400);
    expect(plain.headers['content-type']).toMatch(
      /^application\/problem\+json/,
    );
    expect(plain.body.type).toBe('urn:api-reference:problem:bad-request');

    const form = await server()
      .post('/api/v1/things')
      .type('form')
      .send({ name: 'x' });
    expect(form.status).toBe(400);
  });

  it('answers a path id that is not a UUID with 404, like an unknown one', async () => {
    const bad = await server().get('/api/v1/things/not-a-uuid');
    expect(bad.status).toBe(404);
    expect(bad.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(bad.body).toMatchObject({
      type: 'urn:api-reference:problem:not-found',
      title: 'Not Found',
      status: 404,
    });
    const upper = await server().get(
      '/api/v1/things/00000000-0000-4000-8000-00000000000A',
    );
    expect(upper.status).toBe(404);
    const good = await server().get(
      '/api/v1/things/00000000-0000-4000-8000-000000000001',
    );
    expect(good.status).toBe(200);
    expect(good.body).toEqual({ id: '00000000-0000-4000-8000-000000000001' });
  });

  it('answers an unknown route with a 404 problem', async () => {
    const response = await server().get('/api/v1/nothing-here');
    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toMatch(
      /^application\/problem\+json/,
    );
    expect(response.body.type).toBe('urn:api-reference:problem:not-found');
  });

  it('answers 422 with field and code, and errors only on 422', async () => {
    const response = await server().post('/api/v1/things').send({});
    expect(response.status).toBe(422);
    expect(response.headers['content-type']).toMatch(
      /^application\/problem\+json/,
    );
    expect(response.body).toMatchObject({
      type: 'urn:api-reference:problem:validation-error',
      title: 'Validation failed',
      status: 422,
    });
    expect(response.body.errors).toEqual([
      { field: 'name', code: 'required', message: expect.any(String) },
    ]);
  });

  it('keeps the error code a service raises, such as unknown_reference', async () => {
    const response = await server().get('/api/v1/things/unknown-reference');
    expect(response.status).toBe(422);
    expect(response.body.errors).toMatchObject([
      { field: 'category_id', code: 'unknown_reference' },
    ]);
  });

  it('maps 401, 403 and 409 to their problem types', async () => {
    const cases: Array<[string, number, string]> = [
      ['unauthorized', 401, 'unauthorized'],
      ['forbidden', 403, 'forbidden'],
      ['conflict', 409, 'conflict'],
    ];
    for (const [path, status, slug] of cases) {
      const response = await server().get(`/api/v1/things/${path}`);
      expect(response.status).toBe(status);
      expect(response.headers['content-type']).toMatch(
        /^application\/problem\+json/,
      );
      expect(response.body.type).toBe(`urn:api-reference:problem:${slug}`);
      expect(response.body.status).toBe(status);
      expect(response.body.errors).toBeUndefined();
    }
  });

  it('answers an unexpected error with a bare 500 that leaks nothing', async () => {
    const response = await server().get('/api/v1/things/boom');
    expect(response.status).toBe(500);
    expect(response.headers['content-type']).toMatch(
      /^application\/problem\+json/,
    );
    expect(response.body).toEqual({
      type: 'urn:api-reference:problem:internal-error',
      title: 'Internal Server Error',
      status: 500,
    });
    const text = JSON.stringify(response.body);
    expect(text).not.toMatch(/relation|users|secret|srv|\.ts|stack/i);
  });
});
