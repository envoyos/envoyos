/**
 * What tide says on Telegram when X changes what it sends: an operation it can't read any more, the same operation
 * read again, and requests it doesn't know on pages it reads.
 *
 * @since 0.0.1
 */
import type { OperationDrift } from "../capture/Drift.ts"
import { escapeMarkdown } from "./Messages.ts"

const code = (text: string) => `\`${text.replaceAll("`", "'")}\``

const cut = (text: string, length: number) => text.length > length ? `${text.slice(0, length - 1)}…` : text

/**
 * An operation tide can't read any more: which, how many of its latest capture's items failed, the first error, and
 * what to do. Its captures are kept, so nothing is lost.
 *
 * **Example** (Posts failing on the home feed)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import * as DateTime from "effect/DateTime"
 * import { xChangedMessage } from "@envoyos/tide-domain/notifications/DriftMessages"
 *
 * const at = DateTime.makeUnsafe("2026-12-11T08:00:00Z")
 * const message = xChangedMessage({
 *   operation: "HomeTimeline", broken: true, failed: 40, total: 50, firstFailure: "legacy.full_text: missing",
 *   since: at, streak: 1, lastAt: at
 * })
 * assert.isTrue(message.startsWith("**X changed what it sends**"))
 * ```
 *
 * @stability unstable
 * @category alerts
 * @since 0.0.1
 */
export const xChangedMessage = (drift: OperationDrift): string =>
  [
    "**X changed what it sends**",
    `tide couldn't read ${drift.failed} of ${drift.total} items in ${code(drift.operation)}${
      drift.streak > 1 ? `, ${drift.streak} captures in a row` : ""
    }.`,
    ...(drift.firstFailure === null ? [] : [`First error: ${code(cut(drift.firstFailure, 200))}`]),
    "Nothing is lost: the captures are kept. Fix the parser in `packages/x`, raise `PARSER_VERSION`, then rebuild " +
    "with `reparse --below <the new version>` (try `--dry-run` first)."
  ].join("\n\n")

/**
 * An operation tide reads again: its latest capture parsed clean.
 *
 * @stability unstable
 * @category alerts
 * @since 0.0.1
 */
export const xFixedMessage = (operation: string): string =>
  `**Reading X again**\n\n${
    code(operation)
  } parsed clean in the latest capture. Rebuild the captures taken while it failed if you haven't.`

/**
 * Requests on pages tide reads whose operation it doesn't know, seen first today: X may have renamed one tide reads.
 * Each with the kinds of page it was on; at most ten, then how many more.
 *
 * @stability unstable
 * @category alerts
 * @since 0.0.1
 */
export const xUnknownMessage = (
  operations: ReadonlyArray<{ readonly operation: string; readonly pageKinds: ReadonlyArray<string> }>
): string => {
  const shown = operations.slice(0, 10).map((each) =>
    `- ${code(each.operation)} on ${escapeMarkdown(each.pageKinds.join(", ") || "a page")}`
  )
  const more = operations.length > 10 ? [`and ${operations.length - 10} more.`] : []
  return [
    "**New requests on X**",
    `X's pages made requests tide doesn't read. If one replaces an operation tide reads, add it to ${
      code("packages/x/src/Operations.ts")
    }:`,
    [...shown, ...more].join("\n"),
    "Settings, Extension lists them with the pages they came from."
  ].join("\n\n")
}
