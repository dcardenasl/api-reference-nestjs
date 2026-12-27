import { readFileSync } from 'node:fs';

const read = (path: string): string =>
  readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

/** Statements of a SQL script without comments, with collapsed whitespace. */
function statements(sql: string): string[] {
  return sql
    .replace(/--.*$/gm, '')
    .split(';')
    .map((statement) =>
      statement
        .replace(/\s+/g, ' ')
        .replace(/\( /g, '(')
        .replace(/ \)/g, ')')
        .trim(),
    )
    .filter((statement) => statement.length > 0);
}

const reference = read('docs/spec/reference-schema.sql');
const migration = read('prisma/migrations/0001_init/migration.sql');
const prismaSchema = read('prisma/schema.prisma');

describe('migration 0001_init', () => {
  it('has exactly the statements of reference-schema.sql', () => {
    expect(statements(migration)).toEqual(statements(reference));
  });

  it('creates the six tables', () => {
    const tables = statements(migration)
      .map((statement) => /^CREATE TABLE (\w+)/.exec(statement)?.[1])
      .filter(Boolean);
    expect(tables).toEqual([
      'users',
      'refresh_tokens',
      'categories',
      'products',
      'audit_entries',
      'jobs',
    ]);
  });

  it('keeps the CHECK constraints and the lower() unique indexes', () => {
    const sql = statements(migration).join('\n');
    expect(sql).toContain(
      'CREATE UNIQUE INDEX users_email_lower_uq ON users (lower(email))',
    );
    expect(sql).toContain(
      'CREATE UNIQUE INDEX categories_name_lower_uq ON categories (lower(name))',
    );
    expect(sql).toContain(
      'CREATE UNIQUE INDEX products_sku_lower_uq ON products (lower(sku))',
    );
    expect(sql).toContain("CHECK (role IN ('admin', 'user'))");
    expect(sql).toContain('CHECK (price_cents BETWEEN 0 AND 100000000)');
    expect(sql).toContain('CHECK (stock >= 0)');
  });

  it('declares audit_entries.actor_id without a foreign key', () => {
    const audit = statements(migration).find((s) =>
      s.startsWith('CREATE TABLE audit_entries'),
    );
    expect(audit).not.toContain('REFERENCES');
  });
});

describe('prisma/schema.prisma', () => {
  it('maps every table of the reference schema', () => {
    for (const table of [
      'users',
      'refresh_tokens',
      'categories',
      'products',
      'audit_entries',
      'jobs',
    ]) {
      expect(prismaSchema).toContain(`@@map("${table}")`);
    }
  });

  it('maps every column of the reference schema', () => {
    const columns = new Set<string>();
    for (const statement of statements(reference)) {
      const body = /^CREATE TABLE \w+ \((.*)\)$/.exec(statement)?.[1];
      if (!body) continue;
      for (const part of body.split(/,(?![^(]*\))/)) {
        const name = part.trim().split(' ')[0];
        if (name && !['PRIMARY', 'CHECK'].includes(name)) columns.add(name);
      }
    }
    expect(columns.size).toBeGreaterThan(30);
    for (const column of columns) {
      const camel = column.replace(/_(\w)/g, (_, c: string) => c.toUpperCase());
      const mapped = column === camel ? camel : `@map("${column}")`;
      expect(prismaSchema, column).toContain(mapped);
    }
  });

  it('keeps the non lower() indexes with the names of the reference', () => {
    for (const statement of statements(reference)) {
      const name = /^CREATE (?:UNIQUE )?INDEX (\w+) .*$/.exec(statement)?.[1];
      if (name && !statement.includes('lower(')) {
        expect(prismaSchema, name).toContain(`"${name}"`);
      }
    }
  });
});
