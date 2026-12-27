import {
  type ErrorCode,
  type FieldError,
  ValidationException,
} from './problem.js';

export const DEFAULT_PAGE = 1;
export const DEFAULT_PER_PAGE = 20;
export const MAX_PER_PAGE = 100;
/** Longest `q` accepted, counted in code points after trimming. */
export const MAX_Q_LENGTH = 200;
/** Largest row offset accepted: beyond it the database driver cannot take the value. */
const MAX_OFFSET = 2_147_483_647;

export interface SortSpec {
  /** Sortable fields as the API names them (`created_at`); a `-` prefix on the request means descending. */
  allowed: readonly string[];
  /** Default `sort` value, with its `-` prefix when descending. */
  default: string;
}

export interface ListQuery {
  page: number;
  perPage: number;
  offset: number;
  sort: { field: string; direction: 'asc' | 'desc' };
  /** Search text, already trimmed; absent when empty. */
  q?: string;
}

function invalid(field: string, code: ErrorCode, message: string): FieldError {
  return { field, code, message };
}

function integerParam(
  raw: unknown,
  field: string,
  fallback: number,
  min: number,
  max: number,
  errors: FieldError[],
): number {
  if (raw === undefined) return fallback;
  if (typeof raw !== 'string' || !/^-?\d+$/.test(raw)) {
    errors.push(
      invalid(field, 'invalid_format', `${field} must be an integer.`),
    );
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    errors.push(
      invalid(
        field,
        'out_of_range',
        `${field} must be between ${min} and ${max}.`,
      ),
    );
    return fallback;
  }
  return value;
}

/** Reads `page`, `per_page`, `sort` and `q` (A.3). Invalid values are one 422 listing every bad parameter. */
export function parseListQuery(
  raw: Record<string, unknown>,
  spec: SortSpec,
): ListQuery {
  const errors: FieldError[] = [];
  // PostgreSQL text cannot hold U+0000: any text value that carries it is a 422, never a database 500.
  const nul = Object.entries(raw)
    .filter(([, value]) =>
      (Array.isArray(value) ? value : [value]).some(
        (item) => typeof item === 'string' && item.includes('\u0000'),
      ),
    )
    .map(([key]) => key);
  const perPage = integerParam(
    raw['per_page'],
    'per_page',
    DEFAULT_PER_PAGE,
    1,
    MAX_PER_PAGE,
    errors,
  );
  const page = integerParam(
    raw['page'],
    'page',
    DEFAULT_PAGE,
    1,
    Number.MAX_SAFE_INTEGER,
    errors,
  );
  if (errors.length === 0 && (page - 1) * perPage > MAX_OFFSET) {
    errors.push(invalid('page', 'out_of_range', 'page is too large.'));
  }

  let sortValue = spec.default;
  if (raw['sort'] !== undefined && raw['sort'] !== '') {
    const requested = raw['sort'];
    // The requested value is either an allowed field or an allowed field with a single `-` prefix.
    const field =
      typeof requested === 'string' ? requested.replace(/^-/, '') : undefined;
    if (
      typeof requested === 'string' &&
      field !== undefined &&
      !field.startsWith('-') &&
      spec.allowed.includes(field)
    ) {
      sortValue = requested;
    } else {
      errors.push(
        invalid(
          'sort',
          'invalid_value',
          `sort must be one of: ${spec.allowed.join(', ')}.`,
        ),
      );
    }
  }
  for (const field of nul) {
    const index = errors.findIndex((error) => error.field === field);
    const error = invalid(
      field,
      'invalid_format',
      `${field} must not contain the null character.`,
    );
    if (index >= 0) errors[index] = error;
    else errors.push(error);
  }
  const trimmedQ = typeof raw['q'] === 'string' ? raw['q'].trim() : '';
  if (
    [...trimmedQ].length > MAX_Q_LENGTH &&
    !errors.some((error) => error.field === 'q')
  ) {
    errors.push(
      invalid(
        'q',
        'too_long',
        `q must be at most ${MAX_Q_LENGTH} characters.`,
      ),
    );
  }
  if (errors.length > 0) throw new ValidationException(errors);

  const descending = sortValue.startsWith('-');
  const q = typeof raw['q'] === 'string' ? raw['q'].trim() : '';
  return {
    page,
    perPage,
    offset: (page - 1) * perPage,
    sort: {
      field: descending ? sortValue.slice(1) : sortValue,
      direction: descending ? 'desc' : 'asc',
    },
    ...(q === '' ? {} : { q }),
  };
}

/**
 * ORDER BY for the query: the requested field, then `id` ascending so the order is deterministic.
 * `columns` maps an API field to the model field when they differ (`created_at` to `createdAt`).
 */
export function toOrderBy(
  sort: ListQuery['sort'],
  columns: Record<string, string> = {},
): Array<Record<string, 'asc' | 'desc'>> {
  const column = columns[sort.field] ?? sort.field;
  const order: Array<Record<string, 'asc' | 'desc'>> = [
    { [column]: sort.direction },
  ];
  if (column !== 'id') order.push({ id: 'asc' });
  return order;
}

/** Escapes `\`, `%` and `_` so user text matches literally inside `LIKE`/`ILIKE ... ESCAPE '\'`. */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}

/** Case-insensitive substring pattern for `ILIKE`, with the wildcards of `q` escaped. */
export function containsPattern(text: string): string {
  return `%${escapeLike(text)}%`;
}

export interface Page<T> {
  data: T[];
  meta: { page: number; per_page: number; total: number; total_pages: number };
  links: {
    self: string;
    first: string;
    prev: string | null;
    next: string | null;
    last: string;
  };
}

/**
 * Builds the list envelope. `path` is the route path (`/api/v1/products`) and `query` the request's raw
 * query, whose filters and order are kept in every link.
 */
export function buildPage<T>(input: {
  data: T[];
  total: number;
  page: number;
  perPage: number;
  path: string;
  query: Record<string, unknown>;
}): Page<T> {
  const { data, total, page, perPage, path, query } = input;
  const totalPages = Math.ceil(total / perPage);
  const last = Math.max(totalPages, 1);
  const link = (target: number): string => {
    const params = new URLSearchParams({
      page: String(target),
      per_page: String(perPage),
    });
    for (const [key, value] of Object.entries(query)) {
      if (key === 'page' || key === 'per_page' || value === undefined) continue;
      for (const item of Array.isArray(value) ? value : [value])
        params.append(key, String(item));
    }
    return `${path}?${params.toString()}`;
  };
  return {
    data,
    meta: { page, per_page: perPage, total, total_pages: totalPages },
    links: {
      self: link(page),
      first: link(1),
      prev: page > 1 ? link(Math.min(page - 1, last)) : null,
      next: page < totalPages ? link(page + 1) : null,
      last: link(last),
    },
  };
}
