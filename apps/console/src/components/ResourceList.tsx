/**
 * Resource view.
 * @stability unstable
 * @since 0.0.1
 */
import { Outlet } from "@tanstack/react-router"
import type { ComponentProps, ReactNode } from "react"

import { useScreen } from "../hooks/useScreen.ts"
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
    header?: ReactNode
    toolbar?: ReactNode
    inspector?: ReactNode
    children?: ReactNode
    render?: ComponentProps<typeof Collection>["children"]
  }
) {
  const screen = useScreen()
  return (
    <>
      <div
        className={screen.selected ? "invisible h-full overflow-auto" : "h-full overflow-auto"}
        inert={!!screen.selected}
      >
        {props.header}
        {screen.rows.length > 0 && props.children}
        <Collection {...screen} toolbar={props.toolbar} rows={props.rows ?? screen.rows}>{props.render}</Collection>
      </div>
      {screen.selected && (
        <Inspector key={screen.view.id} fullPage {...screen} row={screen.selected}>
          {props.inspector ?? <Outlet />}
        </Inspector>
      )}
    </>
  )
}
