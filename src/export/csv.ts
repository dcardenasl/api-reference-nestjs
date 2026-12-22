export const CSV_HEADER = [
  'id',
  'sku',
  'name',
  'description',
  'price_cents',
  'category_id',
  'stock',
  'active',
  'created_at',
  'updated_at',
] as const;

export interface CsvProduct {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  priceCents: number;
  categoryId: string;
  stock: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const FORMULA_START = /^[=+\-@\t\r]/;
const NEEDS_QUOTES = /[",\r\n]/;

/** RFC 4180 field: quoted when it holds a comma, a quote or a line break, with the quotes doubled. */
export function csvField(value: string): string {
  return NEEDS_QUOTES.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** A text value a spreadsheet could run as a formula gets a leading single quote (A.6). */
export function csvText(value: string | null): string {
  if (value === null) return '';
  return csvField(FORMULA_START.test(value) ? `'${value}` : value);
}

export const csvHeaderLine = (): string => `${CSV_HEADER.join(',')}\r\n`;

/** The lines of the given products, each ended by CRLF. */
export function csvRows(products: readonly CsvProduct[]): string {
  return products
    .map(
      (p) =>
        [
          csvText(p.id),
          csvText(p.sku),
          csvText(p.name),
          csvText(p.description),
          String(p.priceCents),
          csvText(p.categoryId),
          String(p.stock),
          p.active ? 'true' : 'false',
          p.createdAt.toISOString(),
          p.updatedAt.toISOString(),
        ].join(',') + '\r\n',
    )
    .join('');
}
