/** The Postgres error behind a failed query, unwrapping Drizzle's DrizzleQueryError. */
export function pgError(e: unknown): { code?: string; constraint_name?: string } {
  const err = e as { code?: string; constraint_name?: string; cause?: unknown } | null
  if (err?.code) return err
  return (err?.cause as { code?: string; constraint_name?: string } | undefined) ?? {}
}

/** A unique-constraint violation (optionally on a named index). */
export const isUniqueViolation = (e: unknown, constraint?: string) => {
  const pg = pgError(e)
  return pg.code === '23505' && (!constraint || (pg.constraint_name ?? '').includes(constraint))
}
