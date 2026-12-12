/** Restore only a missing entry; a newer entry with the same key always wins. */
export function restoreDeletedEntry<T>(
  rows: T[],
  entry: T,
  key: (entry: T) => string,
  limit = 5000,
) {
  return rows.length >= limit || rows.some((row) => key(row) === key(entry))
    ? rows
    : [...rows, entry];
}
