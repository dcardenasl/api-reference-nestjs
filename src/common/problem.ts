import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { STATUS_CODES } from 'node:http';

/** Values allowed in `errors[].code` (A.2). */
export type ErrorCode =
  | 'required'
  | 'invalid_format'
  | 'too_short'
  | 'too_long'
  | 'out_of_range'
  | 'invalid_value'
  | 'unknown_reference'
  | 'unknown_field';

export interface FieldError {
  field: string;
  code: ErrorCode;
  message: string;
}

/** Problem Details body (RFC 9457) as shaped by A.2. */
export interface Problem {
  type: string;
  title: string;
  status: number;
  detail?: string;
  errors?: FieldError[];
}

export const PROBLEM_CONTENT_TYPE = 'application/problem+json; charset=utf-8';
const TYPE_PREFIX = 'urn:api-reference:problem:';

const KNOWN: Record<number, readonly [slug: string, title: string]> = {
  400: ['bad-request', 'Bad Request'],
  401: ['unauthorized', 'Unauthorized'],
  403: ['forbidden', 'Forbidden'],
  404: ['not-found', 'Not Found'],
  409: ['conflict', 'Conflict'],
  422: ['validation-error', 'Validation failed'],
  500: ['internal-error', 'Internal Server Error'],
};

/** 422 carrying field errors. Thrown by validation, pagination and services (e.g. `unknown_reference`). */
export class ValidationException extends HttpException {
  constructor(readonly errors: FieldError[]) {
    super('Validation failed', 422);
  }
}

export function buildProblem(
  status: number,
  options: { detail?: string; errors?: FieldError[] } = {},
): Problem {
  const known = KNOWN[status];
  const [slug, title] =
    known ??
    (status >= 500
      ? [KNOWN[500]![0], STATUS_CODES[status] ?? KNOWN[500]![1]]
      : [KNOWN[400]![0], STATUS_CODES[status] ?? KNOWN[400]![1]]);
  const problem: Problem = { type: TYPE_PREFIX + slug, title, status };
  if (options.detail !== undefined && status < 500)
    problem.detail = options.detail;
  if (status === 422 && options.errors) problem.errors = options.errors;
  return problem;
}

export function sendProblem(res: Response, problem: Problem): void {
  res.status(problem.status).set('Content-Type', PROBLEM_CONTENT_TYPE);
  // Every 401 names the scheme (A.1).
  if (problem.status === 401) res.set('WWW-Authenticate', 'Bearer');
  res.send(JSON.stringify(problem));
}

interface HttpLikeError {
  status?: unknown;
  statusCode?: unknown;
  type?: unknown;
}

function statusOf(error: unknown): number | undefined {
  if (error instanceof HttpException) return error.getStatus();
  if (typeof error !== 'object' || error === null) return undefined;
  const { status, statusCode } = error as HttpLikeError;
  const value = typeof status === 'number' ? status : statusCode;
  return typeof value === 'number' && value >= 400 && value <= 599
    ? value
    : undefined;
}

function detailOf(error: unknown): string | undefined {
  if (error instanceof HttpException) {
    const body = error.getResponse();
    if (typeof body === 'string') return body;
    const message = (body as { message?: unknown }).message;
    return typeof message === 'string' ? message : undefined;
  }
  // Raw errors from the body parser: never echo their message, it comes from the parser internals.
  const type = (error as HttpLikeError).type;
  if (type === 'entity.parse.failed') return 'Request body is not valid JSON.';
  if (type === 'entity.too.large') return 'Request body is too large.';
  return undefined;
}

/** Turns every error into `application/problem+json`; a 500 never carries internal details. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger('ProblemFilter');

  catch(error: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    if (res.headersSent) return;
    if (error instanceof ValidationException) {
      sendProblem(res, buildProblem(422, { errors: error.errors }));
      return;
    }
    const status = statusOf(error);
    if (status === undefined || status >= 500) {
      this.logger.error(
        error instanceof Error ? (error.stack ?? error.message) : String(error),
      );
      sendProblem(res, buildProblem(status ?? 500));
      return;
    }
    sendProblem(res, buildProblem(status, { detail: detailOf(error) }));
  }
}

const JSON_CONTENT_TYPE = /^application\/json\s*(;|$)/i;

/** A request that carries a body must declare `application/json`, otherwise 400 (A.1). */
export function requireJsonContentType(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const hasBody =
    req.headers['transfer-encoding'] !== undefined ||
    Number(req.headers['content-length'] ?? 0) > 0;
  const type = req.headers['content-type'];
  if (hasBody && !(type && JSON_CONTENT_TYPE.test(type))) {
    sendProblem(
      res,
      buildProblem(400, { detail: 'Content-Type must be application/json.' }),
    );
    return;
  }
  next();
}
