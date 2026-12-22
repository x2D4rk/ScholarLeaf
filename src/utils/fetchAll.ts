const PAGE_SIZE = 1000

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

// PostgREST caps each response (1000 rows by default). Keeps requesting
// pages until a short page comes back so no rows are silently dropped.
// `build` must return a fresh, ordered query for the given row range.
export async function fetchAll<T>(
  build: (from: number, to: number) => Page<T>,
): Promise<{ data: T[]; error: { message: string } | null }> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await build(from, from + PAGE_SIZE - 1)
    if (error) return { data: [], error }
    rows.push(...(data ?? []))
    if ((data?.length ?? 0) < PAGE_SIZE) return { data: rows, error: null }
  }
}
