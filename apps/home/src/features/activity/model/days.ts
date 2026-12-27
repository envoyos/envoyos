/**
 * Splits the timeline into days.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Consecutive `rows` that share a day, in their order. `dayOf` names the day of an instant in the reader's time zone,
 * and `at` is the first row's instant.
 * @stability unstable
 * @category grouping
 * @since 0.0.1
 */
export function byDay<Row extends { readonly event: { readonly occurred: number } }>(
  rows: ReadonlyArray<Row>,
  dayOf: (at: number) => string
) {
  const days: Array<{ readonly day: string; readonly at: number; readonly rows: Array<Row> }> = []

  for (const row of rows) {
    const day = dayOf(row.event.occurred)
    const open = days.at(-1)

    if (open?.day === day) open.rows.push(row)
    else days.push({ day, at: row.event.occurred, rows: [row] })
  }

  return days
}
