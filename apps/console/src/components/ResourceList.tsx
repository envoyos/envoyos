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
import { ResourceViews } from "./ResourceViews.tsx"

/**
 * Apply the layout selected by this resource route.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ResourceList(
  { layout, caption, children }: Pick<ComponentProps<typeof ResourceViews>, "layout" | "caption"> & {
    children?: ReactNode
  }
) {
  const screen = useScreen()
  return (
    <>
      <div className="h-full overflow-auto" inert={!!screen.selected}>
        {screen.rows.length > 0 && children}
        <Collection {...screen}>
          {(rows) => (
            <ResourceViews caption={caption} page={screen.view.page} layout={layout} rows={rows} href={screen.href} />
          )}
        </Collection>
      </div>
      {screen.selected && (
        <Inspector key={screen.view.id} fullPage {...screen} row={screen.selected}>
          <Outlet />
        </Inspector>
      )}
    </>
  )
}
