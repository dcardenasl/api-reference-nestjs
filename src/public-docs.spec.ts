import { existsSync, readdirSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');
const adrs = readdirSync(new URL('docs/adr/', root))
  .filter((name) => /^\d{4}-.+\.md$/.test(name))
  .map((name) => ({ name, text: read(`docs/adr/${name}`) }));

describe('public documents', () => {
  it('LICENSE is the MIT license', () => {
    const license = read('LICENSE');
    expect(license).toMatch(/^MIT License/);
    expect(license).toMatch(/Copyright \(c\) 2026 \S+/);
    expect(license).toContain('Permission is hereby granted, free of charge');
    expect(license).toContain('THE SOFTWARE IS PROVIDED "AS IS"');
    expect(JSON.parse(read('package.json')).license).toBe('MIT');
  });

  it.each(['SECURITY.md', 'CONTRIBUTING.md'])(
    '%s exists and is in English',
    (name) => {
      expect(existsSync(new URL(name, root))).toBe(true);
      const text = read(name);
      expect(text.length).toBeGreaterThan(200);
      expect(text).not.toMatch(/[áéíóúñ¿¡]/i);
    },
  );

  it('SECURITY.md says how to report a vulnerability privately', () => {
    const text = read('SECURITY.md');
    expect(text).toMatch(/report/i);
    expect(text).toMatch(/private/i);
    expect(text).toMatch(/do not (open|file|post)[^.]*public issue/i);
  });

  it('CONTRIBUTING.md names the gate and the layer rule', () => {
    const text = read('CONTRIBUTING.md');
    expect(text).toContain('sh scripts/check.sh');
    expect(text).toContain('sh scripts/check.sh verify');
    expect(text).toMatch(/layer/i);
  });

  describe('docs/adr', () => {
    it('numbers its records without gaps, from 0001', () => {
      const numbers = adrs.map(({ name }) => Number(name.slice(0, 4)));
      expect(numbers).toEqual(numbers.map((_, index) => index + 1));
    });

    it('gives every record a status, context, decision and consequences', () => {
      expect(adrs.length).toBeGreaterThanOrEqual(4);
      for (const { name, text } of adrs) {
        expect(text, name).toMatch(/^# ADR \d{4}: \S/);
        for (const section of [
          'Status',
          'Context',
          'Decision',
          'Consequences',
        ]) {
          expect(text, `${name} ${section}`).toContain(`## ${section}`);
        }
        expect(text, name).toMatch(/Accepted/);
      }
    });

    it.each([
      ['Prisma', /Prisma 7/, /TypeORM/],
      ['the layer rule', /dependency-cruiser/, /controllers-do-not-touch-data/],
      ['the job queue', /SKIP LOCKED/, /jobs/],
      ['the token design', /HS256/, /SHA-256/],
    ])('records %s', (_title, first, second) => {
      const found = adrs.filter(
        ({ text }) => first.test(text) && second.test(text),
      );
      expect(found.length).toBeGreaterThanOrEqual(1);
    });

    it('records the token design with rotation, reuse detection and argon2id', () => {
      const text =
        adrs.find(({ text: body }) => /HS256/.test(body))?.text ?? '';
      expect(text).toMatch(/family_id/);
      expect(text).toMatch(/argon2id/);
      expect(text).toMatch(/reuse/i);
    });
  });
});
