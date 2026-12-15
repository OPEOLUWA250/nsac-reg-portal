// For tests: a small in-memory stand-in for one Supabase table. It really
// applies the filters on each query, so a test fails if a check is missing
// from an update ("only if still pending"), not just if it was never called.

export type Row = Record<string, unknown>;

export function fakeTable(rows: Row[], { unique = [] }: { unique?: string[] } = {}) {
  const clash = (changes: Row, self?: Row) =>
    unique.some((column) => column in changes && rows.some((r) => r !== self && String(r[column]).toLowerCase() === String(changes[column]).toLowerCase()));

  function query(run: (matching: Row[]) => { data: Row[]; error: { code: string } | null }) {
    const filters: ((r: Row) => boolean)[] = [];
    const where = (filter: (r: Row) => boolean) => (filters.push(filter), builder);
    const result = async () => run(rows.filter((r) => filters.every((f) => f(r))));
    const builder = {
      eq: (column: string, value: unknown) => where((r) => r[column] === value),
      in: (column: string, values: unknown[]) => where((r) => values.includes(r[column])),
      ilike: (column: string, value: string) => where((r) => String(r[column]).toLowerCase() === value.replace(/\\(.)/g, "$1").toLowerCase()),
      lte: (column: string, value: string) => where((r) => String(r[column]) <= value),
      limit: () => builder,
      select: () => builder,
      maybeSingle: async () => {
        const { data, error } = await result();
        return { data: error ? null : (data[0] ?? null), error };
      },
      single: () => builder.maybeSingle(),
      then: (resolve: (value: { data: Row[]; error: { code: string } | null }) => unknown, reject?: (reason: unknown) => unknown) => result().then(resolve, reject),
    };
    return builder;
  }

  return {
    select: () => query((data) => ({ data: data.map((r) => ({ ...r })), error: null })),
    update: (changes: Row) =>
      query((matching) => {
        if (matching.some((r) => clash(changes, r))) return { data: [], error: { code: "23505" } };
        for (const r of matching) Object.assign(r, changes);
        return { data: matching.map((r) => ({ ...r })), error: null };
      }),
    insert: (row: Row) => {
      const refused = clash(row);
      const saved = { created_at: new Date().toISOString(), ...row };
      if (!refused) rows.push(saved);
      return query(() => ({ data: refused ? [] : [{ ...saved }], error: refused ? { code: "23505" } : null }));
    },
  };
}
