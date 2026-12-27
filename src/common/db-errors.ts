function codeOf(error: unknown): unknown {
  return (error as { code?: unknown } | null)?.code;
}

/** A unique index rejected the write (Prisma `P2002`, PostgreSQL `23505`). */
export function isUniqueViolation(error: unknown): boolean {
  const code = codeOf(error);
  return code === 'P2002' || code === '23505';
}

/** A foreign key rejected the write (Prisma `P2003`, PostgreSQL `23503`). */
export function isForeignKeyViolation(error: unknown): boolean {
  const code = codeOf(error);
  return code === 'P2003' || code === '23503';
}
