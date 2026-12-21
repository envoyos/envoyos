/**
 * Group counts for the access lists.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Count the rows that match the current search in each group, after an "All" entry. The counts follow the search, so
 * a group never shows rows the list would hide.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function groupCounts<Row>(
  matches: ReadonlyArray<Row>,
  group: (row: Row) => string
): ReadonlyArray<readonly [string, number]> {
  const groups = new Map<string, number>()

  for (const row of matches) {
    const name = group(row)

    groups.set(name, (groups.get(name) ?? 0) + 1)
  }

  return [["", matches.length], ...groups]
}
