/**
 * Resource view.
 * @stability unstable
 * @since 0.0.1
 */
import { Outlet } from "@tanstack/react-router"
import type { ComponentProps, ReactNode } from "react"

import { useScreen } from "../hooks/useScreen.ts"
import type { DisplayRecord } from "../lib/displayRecord.ts"
import type { Listing, RecordView } from "../lib/listing.ts"
import { Collection } from "./Collection.tsx"
import { Inspector } from "./Inspector.tsx"

/**
 * Apply the layout selected by this resource route.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ResourceList<Row extends DisplayRecord>(
  props: {
    listing: Listing<Row>
    /** How the open record shows. */
    record?: RecordView<Row> | undefined
    rows: ReadonlyArray<Row>
    /** The server cursor of the next page, for a route that owns its rows. */
    next?: string | null | undefined
    /** The open record, when the URL names one. */
    selected?: Row | undefined
    header?: ReactNode
    toolbar?: ReactNode
    /** The page's main button, at the end of the toolbar and in the empty state. */
    action?: ReactNode
    inspector?: ReactNode
    related?: ComponentProps<typeof Inspector>["related"]
    controls?: ReactNode
    children?: ReactNode
    render?: ((records: ReadonlyArray<Row>) => ReactNode) | undefined
  }
) {
  const screen = useScreen()
  const { rows, selected } = props

  return (
    <>
      <div
        className={selected ? "invisible h-full overflow-auto" : "h-full overflow-auto"}
        inert={!!selected}
      >
        {props.header}
        {rows.length > 0 && props.children}
        <Collection listing={props.listing} toolbar={props.toolbar} action={props.action} rows={rows} next={props.next}>
          {props.render}
        </Collection>
      </div>
      {selected && (
        <Inspector
          key={screen.view.id}
          fullPage
          {...screen}
          row={selected}
          record={props.record}
          related={props.related}
          controls={props.controls}
        >
          {props.inspector ?? <Outlet />}
        </Inspector>
      )}
    </>
  )
}
