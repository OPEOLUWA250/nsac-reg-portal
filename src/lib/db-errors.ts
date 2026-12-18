// What a Supabase error means, by its code. Database changes are run by hand
// in Supabase, so the app can be ahead of the database: features say "run the
// setup SQL" instead of failing.

const codeOf = (err: unknown) => (err as { code?: string } | null | undefined)?.code ?? "";

/** The table isn't there yet. */
export const isMissingTable = (err: unknown): boolean => ["42P01", "PGRST205"].includes(codeOf(err));

/** One of the columns isn't there yet. */
export const isMissingColumn = (err: unknown): boolean => ["42703", "PGRST204"].includes(codeOf(err));

/** The table, or one of its columns, isn't there yet. */
export const isNotSetUp = (err: unknown): boolean => isMissingTable(err) || isMissingColumn(err);

/** Another row already has this value (email, code…). */
export const isDuplicate = (err: unknown): boolean => codeOf(err) === "23505";
