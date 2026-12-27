/**
 * What the palette lists and says: its command values, the filter that keeps server results, and the outcome of a run
 * in plain words.
 * @stability unstable
 * @since 0.0.1
 */
import type { HomeOperation, OperationRun } from "@envoyos/api/Operations"

/**
 * A place the palette opens: an app, a shortcut or command an app declares, or a search result.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Destination {
  /** The app whose tile leads the row. */
  readonly id?: string | undefined
  readonly name: string
  readonly href: string
  readonly section?: string | undefined
}

/**
 * The value prefix of a search result. Core already matched results, so the palette never filters them out.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const resultPrefix = "result:"

/**
 * The value prefix of another app that opens a search result. It follows its result, so it is never filtered out.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const withPrefix = "with:"

/**
 * Keeps search results, the apps that open them, and the local commands whose label or keywords contain every word of the query.
 * @stability unstable
 * @category filters
 * @since 0.0.1
 */
export const matches = (
  item: { readonly value: string; readonly label: string; readonly keywords?: ReadonlyArray<string> | undefined },
  query: string
) => {
  if (item.value.startsWith(resultPrefix) || item.value.startsWith(withPrefix)) return true

  const text = [item.label, ...item.keywords ?? []].join(" ").toLowerCase()

  return query.toLowerCase().split(/\s+/).every((word) => text.includes(word))
}

/**
 * The command value of an operation, unique across apps and versions.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const operationValue = (operation: HomeOperation) =>
  "operation:" + operation.app + "/" + operation.name + "@" + operation.version

/**
 * What the toast says once Core answers a run of `operation`.
 * @stability unstable
 * @category copy
 * @since 0.0.1
 */
export const outcome = (operation: HomeOperation, status: OperationRun["status"]) => {
  switch (status) {
    case "succeeded":
      return { tone: "success", message: operation.title + " finished." } as const
    case "failed":
      return { tone: "error", message: operation.title + " failed. Check the run in Console, then try again." } as const
    case "cancelled":
      return { tone: "neutral", message: operation.title + " was cancelled." } as const
    case "waiting_approval":
      return { tone: "neutral", message: operation.title + " is waiting for your approval in Console." } as const
    case "running":
      return {
        tone: "neutral",
        message: operation.title + " is still running. It keeps going in the background."
      } as const
  }
}
