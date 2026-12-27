import { csvField, csvHeaderLine, csvRows, csvText } from './csv.js';

const product = (over: Record<string, unknown> = {}) => ({
  id: '9d3e4b71-2c58-4a0f-b6e3-1f7a8c5d2e44',
  sku: 'KB-MECH-01',
  name: 'Mechanical keyboard',
  description: 'Tenkeyless, brown switches' as string | null,
  priceCents: 8990,
  categoryId: '5a1c7e92-0b3d-4f6a-8e21-9c4d7b3a6f10',
  stock: 25,
  active: true,
  createdAt: new Date('2026-12-21T15:04:05Z'),
  updatedAt: new Date('2026-12-21T15:04:05Z'),
  ...over,
});

describe('csv', () => {
  it('writes the exact header row ended by CRLF', () => {
    expect(csvHeaderLine()).toBe(
      'id,sku,name,description,price_cents,category_id,stock,active,created_at,updated_at\r\n',
    );
  });

  it('writes one CRLF-ended row per product, quoting the comma and writing a null description empty', () => {
    expect(
      csvRows([product(), product({ description: null, active: false })]),
    ).toBe(
      '9d3e4b71-2c58-4a0f-b6e3-1f7a8c5d2e44,KB-MECH-01,Mechanical keyboard,"Tenkeyless, brown switches",8990,5a1c7e92-0b3d-4f6a-8e21-9c4d7b3a6f10,25,true,2026-12-21T15:04:05.000Z,2026-12-21T15:04:05.000Z\r\n' +
        '9d3e4b71-2c58-4a0f-b6e3-1f7a8c5d2e44,KB-MECH-01,Mechanical keyboard,,8990,5a1c7e92-0b3d-4f6a-8e21-9c4d7b3a6f10,25,false,2026-12-21T15:04:05.000Z,2026-12-21T15:04:05.000Z\r\n',
    );
    expect(csvRows([])).toBe('');
  });

  it('quotes fields with quotes, commas and line breaks, doubling the quotes', () => {
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('a\nb')).toBe('"a\nb"');
    expect(csvField('a\r\nb')).toBe('"a\r\nb"');
    expect(csvField('plain')).toBe('plain');
  });

  it.each(['=1+1', '+1', '-1', '@SUM(A1)', '\tx'])(
    'prefixes a single quote to %j',
    (value) => {
      expect(csvText(value)).toBe(`'${value}`);
    },
  );

  it('prefixes a value starting with CR and then quotes it for the line break', () => {
    expect(csvText('\rx')).toBe('"\'\rx"');
  });

  it('prefixes before quoting when the value also needs quotes', () => {
    expect(csvText('=A1,"b"')).toBe('"\'=A1,""b"""');
  });

  it('leaves safe text alone and applies the rule to sku, name and description', () => {
    expect(csvText('a-b=c')).toBe('a-b=c');
    expect(csvText('')).toBe('');
    expect(csvText(null)).toBe('');
    const row = csvRows([
      product({ sku: '-sku', name: '=cmd', description: '@x' }),
    ]);
    expect(row).toContain(",'-sku,'=cmd,'@x,");
  });
});
