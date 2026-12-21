/**
 * Resource view.
 * @stability unstable
 * @since 0.0.1
 */
import { Outlet } from "@tanstack/react-router"
import type { ComponentProps, ReactNode } from "react"

import { useScreen } from "../hooks/useScreen.ts"
import type { Entry } from "../lib/records.ts"
import { Collection } from "./Collection.tsx"
import { Inspector } from "./Inspector.tsx"

/**
 * Apply the layout selected by this resource route.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ResourceList(
  props: {
    rows?: ReturnType<typeof useScreen>["rows"]
    /** The server cursor of the next page, for a route that owns its rows. */
    next?: string | null | undefined
    /** The fields the open record's properties view shows. */
    properties?: ReadonlyArray<string> | undefined
    /** The open record, for a route that owns its rows. Defaults to the shell's selection. */
    selected?: Entry | undefined
    header?: ReactNode
    toolbar?: ReactNode
    inspector?: ReactNode
    /** The server's cursor for the following page, for a route that pages with one. */
    next?: string | null
    related?: ComponentProps<typeof Inspector>["related"]
    controls?: ReactNode
    children?: ReactNode
    render?: ComponentProps<typeof Collection>["children"]
  }
) {
  const screen = useScreen()
  const rows = props.rows ?? screen.rows
  const selected = props.selected ?? screen.selected
  return (
    <>
      <div
        className={selected ? "invisible h-full overflow-auto" : "h-full overflow-auto"}
        inert={!!selected}
      >
        {props.header}
        {rows.length > 0 && props.children}
        <Collection {...screen} toolbar={props.toolbar} rows={rows} next={props.next}>{props.render}</Collection>
      </div>
      {selected && (
        <Inspector
          key={screen.view.id}
          fullPage
          {...screen}
          row={selected}
          related={props.related}
          controls={props.controls}
          properties={props.properties}
        >
          {props.inspector ?? <Outlet />}
        </Inspector>
      )}
    </>
  )
}
