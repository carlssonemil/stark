/** As many rows as the database returns at a time. */
const PAGE_SIZE = 1000;

type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

/**
 * Reads every row, however many there are. The query needs `.order()` with
 * something unique, or rows can be skipped between pages. Rejects on an error.
 */
export async function fetchAll<T>(page: (from: number, to: number) => Page<T>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error || !data) throw new Error("Couldn't read from the database", { cause: error });
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}
