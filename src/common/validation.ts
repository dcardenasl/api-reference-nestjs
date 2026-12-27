import {
  type ArgumentMetadata,
  BadRequestException,
  Injectable,
  NotFoundException,
  type PipeTransform,
} from '@nestjs/common';
import {
  getMetadataStorage,
  validate,
  ValidateIf,
  type ValidationError,
} from 'class-validator';
import {
  type ErrorCode,
  type FieldError,
  ValidationException,
} from './problem.js';

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** A path id that is not a UUID is a 404, the same as an unknown one (A.1). */
@Injectable()
export class UuidParamPipe implements PipeTransform<unknown, string> {
  transform(value: unknown): string {
    if (typeof value !== 'string' || !UUID_V4.test(value)) {
      throw new NotFoundException('Resource not found.');
    }
    return value;
  }
}

const PATCH_DTOS = new WeakSet<object>();

/** Marks a DTO as the body of a PATCH: an empty object is then a 422 `required` on `body`. */
export function PatchDto(): ClassDecorator {
  return (target) => {
    PATCH_DTOS.add(target);
  };
}

const TRIMMED = new WeakMap<object, Set<string>>();

/** A string value of this field is trimmed of surrounding whitespace before it is validated and stored. */
export function Trimmed(): PropertyDecorator {
  return (target, key) => {
    const ctor = target.constructor;
    const keys = TRIMMED.get(ctor) ?? new Set<string>();
    keys.add(String(key));
    TRIMMED.set(ctor, keys);
  };
}

/** The field may be absent. Null is still validated, so it fails unless `Nullable()` is also set. */
export const OptionalField = (): PropertyDecorator =>
  ValidateIf((_object, value) => value !== undefined);

/** The field may be null. Combine with `OptionalField()` for a nullable field that PATCH may omit. */
export const Nullable = (): PropertyDecorator =>
  ValidateIf((_object, value) => value !== null);

/** True when the client sent the field, even as null. This is how PATCH tells "absent" from "null". */
export function isPresent<T extends object>(
  dto: T,
  key: keyof T & string,
): boolean {
  return Object.hasOwn(dto, key);
}

const EMPTY_IS_REQUIRED = new WeakMap<object, Set<string>>();

/** An empty string in this field is 422 `required`, as if the client had not sent it. */
export function EmptyIsRequired(): PropertyDecorator {
  return (target, key) => {
    const ctor = target.constructor;
    const keys = EMPTY_IS_REQUIRED.get(ctor) ?? new Set<string>();
    keys.add(String(key));
    EMPTY_IS_REQUIRED.set(ctor, keys);
  };
}

const FORMAT = [
  'isString',
  'isInt',
  'isNumber',
  'isBoolean',
  'isEmail',
  'isUuid',
  'matches',
  'isDateString',
  'isObject',
  'isArray',
  'isNumberString',
];
const CODE_BY_CONSTRAINT: Record<string, ErrorCode> = {
  ...Object.fromEntries(
    FORMAT.map((name) => [name, 'invalid_format' as const]),
  ),
  minLength: 'too_short',
  arrayMinSize: 'too_short',
  maxLength: 'too_long',
  arrayMaxSize: 'too_long',
  min: 'out_of_range',
  max: 'out_of_range',
  isPositive: 'out_of_range',
  isNegative: 'out_of_range',
  isIn: 'invalid_value',
  isEnum: 'invalid_value',
};
const PRIORITY: ErrorCode[] = [
  'invalid_format',
  'too_short',
  'too_long',
  'out_of_range',
  'invalid_value',
];

function codeFor(error: ValidationError): ErrorCode {
  const names = Object.keys(error.constraints ?? {});
  if (names.includes('whitelistValidation')) return 'unknown_field';
  if (error.value === undefined || error.value === null) return 'required';
  if (
    error.value === '' &&
    error.target !== undefined &&
    EMPTY_IS_REQUIRED.get(error.target.constructor)?.has(error.property)
  ) {
    return 'required';
  }
  const codes = names.map(
    (name) => CODE_BY_CONSTRAINT[name] ?? 'invalid_value',
  );
  return PRIORITY.find((code) => codes.includes(code)) ?? 'invalid_value';
}

function flatten(errors: ValidationError[], prefix = ''): FieldError[] {
  return errors.flatMap((error) => {
    const field = prefix + error.property;
    const own: FieldError[] = error.constraints
      ? [
          {
            field,
            code: codeFor(error),
            message: Object.values(error.constraints)[0] ?? 'Invalid value.',
          },
        ]
      : [];
    return [...own, ...flatten(error.children ?? [], `${field}.`)];
  });
}

/** Field paths (`a.b.0.c`) of every string in `value` that holds U+0000, which PostgreSQL text cannot store. */
function nullCharacterFields(value: unknown, path = ''): string[] {
  if (typeof value === 'string') {
    return value.includes('\u0000') ? [path] : [];
  }
  if (typeof value !== 'object' || value === null) return [];
  const join = (key: string | number): string =>
    path === '' ? String(key) : `${path}.${key}`;
  // Arrays and objects are walked explicitly, at any depth, root included.
  if (Array.isArray(value)) {
    return value.flatMap((child: unknown, index) =>
      nullCharacterFields(child, join(index)),
    );
  }
  return Object.entries(value).flatMap(([key, child]) =>
    nullCharacterFields(child, join(key)),
  );
}

function isDto(metatype: unknown): metatype is new () => object {
  return (
    typeof metatype === 'function' &&
    ![String, Boolean, Number, Array, Object].includes(metatype as never)
  );
}

/**
 * Strict body validation (plan NX-D08): unknown fields are 422 `unknown_field`, values are never coerced
 * (a string is not a number), and only the fields the client sent exist on the result, so a PATCH can tell
 * an absent field from an explicit null with `isPresent`.
 */
@Injectable()
export class StrictValidationPipe implements PipeTransform {
  async transform(
    value: unknown,
    metadata: ArgumentMetadata,
  ): Promise<unknown> {
    const { metatype } = metadata;
    if (metadata.type !== 'body' || !isDto(metatype)) return value;
    const raw = value ?? {};
    if (typeof raw !== 'object' || Array.isArray(raw)) {
      throw new BadRequestException('Request body must be a JSON object.');
    }
    const sent = Object.keys(raw);
    if (sent.length === 0 && PATCH_DTOS.has(metatype)) {
      throw new ValidationException([
        {
          field: 'body',
          code: 'required',
          message: 'At least one field is required.',
        },
      ]);
    }
    // class-validator's own whitelist misses names inherited from Object.prototype ("constructor",
    // "__proto__"), so the unknown fields are found here against the DTO's declared properties.
    const known = new Set(
      getMetadataStorage()
        .getTargetValidationMetadatas(
          metatype,
          undefined as never,
          false,
          false,
        )
        .map((metadata) => metadata.propertyName),
    );
    const unknown: FieldError[] = sent
      .filter((key) => !known.has(key))
      .map((field) => ({
        field,
        code: 'unknown_field',
        message: `Unknown field ${field}.`,
      }));
    const dto = new metatype();
    const trimmed = TRIMMED.get(metatype);
    for (const key of sent.filter((name) => known.has(name))) {
      const sentValue = (raw as Record<string, unknown>)[key];
      // defineProperty, not assignment, so no key can ever reach the prototype.
      Object.defineProperty(dto, key, {
        value:
          trimmed?.has(key) && typeof sentValue === 'string'
            ? sentValue.trim()
            : sentValue,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    const errors = await validate(dto, { forbidUnknownValues: true });
    const nul = nullCharacterFields(raw);
    if (errors.length > 0 || unknown.length > 0 || nul.length > 0) {
      const nulErrors: FieldError[] = nul.map((field) => ({
        field,
        code: 'invalid_format',
        message: `${field} must not contain the null character.`,
      }));
      const others = [...flatten(errors), ...unknown].filter(
        (error) => !nul.includes(error.field),
      );
      throw new ValidationException([...others, ...nulErrors]);
    }
    // Class fields declared without a value can exist as undefined: drop them, the client did not send them.
    for (const key of Object.keys(dto)) {
      if (
        !sent.includes(key) &&
        (dto as Record<string, unknown>)[key] === undefined
      ) {
        delete (dto as Record<string, unknown>)[key];
      }
    }
    return dto;
  }
}
