/**
 * Copy and availability for one action on one kind of record.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * A feature declares its actions as a record typed `satisfies Record<string, RecordAction<Row>>`, so a menu, a
 * confirmation and a receipt read the same label.
 *
 * ```ts
 * import type { RecordAction } from "./lib/recordAction.ts"
 *
 * export const runActions = {
 *   retry: { label: "Retry", receipt: "Retry queued", danger: false, available: (run) => run.status === "failed" },
 *   cancel: { label: "Cancel", receipt: "Run cancelled", danger: true, available: (run) => run.status === "running" }
 * } satisfies Record<string, RecordAction<Run>>
 * ```
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface RecordAction<Row> {
  readonly label: string
  /** The confirmation's title. Defaults to the label as a question. */
  readonly question?: string
  readonly receipt: string
  readonly danger: boolean
  readonly available: (row: Row) => boolean
}
