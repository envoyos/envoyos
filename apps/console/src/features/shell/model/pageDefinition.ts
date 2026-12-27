/**
 * What the shell needs to know about one Console page.
 * @stability unstable
 * @since 0.0.1
 */
import type { SystemIcon } from "@envoyos/ui/icons"

/**
 * Navigation sections, in sidebar order.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const sections = [
  "Console",
  "Inbox",
  "Apps",
  "AI",
  "Connections",
  "Files and backups",
  "Automations",
  "Database",
  "Monitoring",
  "Server",
  "Access",
  "Workspace",
  "System"
] as const

/**
 * A navigation section.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Section = typeof sections[number]

/**
 * A page's navigation entry, header and link rules. Each feature exports its own, and `pages.ts` composes them.
 * `P` is the page key, so a sub-page names its parent tab by key.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PageDefinition<P extends string = string> {
  readonly label: string
  readonly icon: SystemIcon
  readonly section: Section
  /** The page's path, when it is not `/<key>`. */
  readonly path?: string
  /** The document's meta description. */
  readonly description: string
  /** `false` when rows open nothing, so `?id=` selects no record. */
  readonly records?: false
  /** The record ID is a path segment, as in `/runs/<id>`, instead of `?id=`. */
  readonly recordPath?: true
  /** The header shows the time range menu. */
  readonly timeRange?: true
  /** The header shows the telemetry filters, with the trace modes for `traces`. Links to the page keep `mode`. */
  readonly signals?: "traces" | "records"
  /**
   * The page filters by `?app=`. Links between pages of the same scope keep it. `telemetry` accepts several app
   * slugs; `intelligence` accepts one app slug or installation ID.
   */
  readonly apps?: "telemetry" | "intelligence"
  /** The page filters by app in place, so a changed `?app=` keeps the screen and its chosen metric. */
  readonly appInPlace?: true
  /** An open record replaces the list instead of opening over it. */
  readonly recordReplacesList?: true
  /** The open record is an app, so links to `telemetry` pages filter by it. */
  readonly appRecord?: true
  /** Search parameters the page reads into its view. */
  readonly params?: ReadonlyArray<"area" | "level" | "trace">
  /** Search parameters a link from the page to itself keeps. */
  readonly keep?: ReadonlyArray<string>
  /** The primary tab this page shows under, as a secondary view. */
  readonly tab?: P
  /** Tabs for `?folder=` values, the first for no folder. */
  readonly views?: ReadonlyArray<readonly [label: string, folder: string]>
  /** The document title: the installation's SEO title, or the open settings area. Defaults to the label. */
  readonly title?: "brand" | "area"
}
