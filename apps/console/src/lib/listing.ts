/**
 * What a feature tells the shared list and record views about its rows.
 * @stability unstable
 * @since 0.0.1
 */
import type { IllustrationProps } from "@envoyos/ui/illustration"
import type { ComponentType, ReactNode } from "react"

import type { Page } from "../features/shell/model/pages.ts"
import type { Column } from "./collection.ts"
import { type DisplayRecord, keyOf } from "./displayRecord.ts"

/**
 * A link to a page, optionally to one record or an older server page.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Href = (page: Page, id?: string, before?: string) => string

/**
 * One page's list: its columns, how a row is named and where it opens, and its empty state.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Listing<Row> {
  /** Columns in display order. The list adds the text filter and the ID column itself. */
  readonly columns: ReadonlyArray<Column<Row>>
  /** The row's title, which search, the text filter and the Name ordering read. Defaults to `title`. */
  readonly title?: ((row: Row) => string) | undefined
  /** The name the list shows. Defaults to the title. */
  readonly name?: ((row: Row) => string) | undefined
  /** Where the row's ID opens, and the row itself unless it is `inline`. */
  readonly link?: ((row: Row, href: Href) => string | undefined) | undefined
  /** The name cell is not a link, because it links by itself or the row opens nothing. Implied without `link`. */
  readonly inline?: boolean | undefined
  /** The name cell, when it is more than the name. `fallback` is the plain name cell. */
  readonly Label?: ComponentType<{ row: Row; timeline: boolean; fallback: ReactNode }> | undefined
  /** The table's first header. Defaults to "Name". */
  readonly heading?: string | undefined
  /** The row's menu, for lists whose rows have their own actions. */
  readonly actions?: ((row: Row) => ReactNode) | undefined
  /** Board cards show the row's `summary`. Defaults to true. */
  readonly summaries?: boolean | undefined
  /** Columns hidden until the operator shows them, besides the ID and trace. */
  readonly hidden?: ReadonlyArray<string> | undefined
  /** Open as a timeline on this date column, when the rows have it. */
  readonly timeline?: string | undefined
  /** More text the search box matches. */
  readonly keywords?: ((row: Row) => ReadonlyArray<unknown>) | undefined
  /** Keeps this list's saved filters and display apart from another list on the same page. */
  readonly key?: string | undefined
  /** The search box's placeholder. Defaults to "Search <page>". */
  readonly placeholder?: string | undefined
  readonly empty: {
    readonly artwork: ComponentType<IllustrationProps>
    /** Defaults to "No <page> yet". */
    readonly title?: string | undefined
    /** Shown only before any filter or cursor applies. */
    readonly guidance?: string | undefined
    /** The page where the owner adds what this list shows, shown only with the guidance. */
    readonly action?: { readonly label: string; readonly page: Page } | undefined
  }
}

/**
 * A row link to the record of the same ID on `page`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function opens(page: Page) {
  return (row: DisplayRecord, href: Href) => href(page, keyOf(row))
}

/**
 * How the record view frames one page's record.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface RecordView<Row> {
  /** The heading. Defaults to the app label when the record is an app, and to its title otherwise. */
  readonly name?: ((row: Row) => string) | undefined
  /** An icon before the heading. */
  readonly Mark?: ComponentType<{ row: Row }> | undefined
  /** Identity controls after the heading, such as a machine's name and icon. */
  readonly Identity?: ComponentType<{ row: Row }> | undefined
  /** `compact` tightens the header and details. */
  readonly layout?: "compact" | undefined
  /** What the page says first: status, app, start and duration. The header then shows the app's mark, not the status. */
  readonly Facts?: ComponentType<{ row: Row }> | undefined
  /** What the page folds away at the end: IDs, versions and rare links. */
  readonly Details?: ComponentType<{ row: Row; trace: string }> | undefined
  /** The record's failure shows as an alert, not as a note. */
  readonly alert?: boolean | undefined
  /** The record's failure in words. Defaults to the text as the server sent it. */
  readonly failure?: ((failure: string) => string) | undefined
  /** The fields the details show, in this order, so a new field never shows by accident. `false` shows none. */
  readonly properties?: false | ReadonlyArray<string> | undefined
  /** Numeric fields the details show as bytes or US dollars. */
  readonly units?: Readonly<Record<string, "bytes" | "usd">> | undefined
  /** The history's rendering. `false` shows no history. */
  readonly History?: false | ComponentType<{ entries: ReadonlyArray<DisplayRecord>; row: Row }> | undefined
}
