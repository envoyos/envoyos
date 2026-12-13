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
  props:
    & { children?: ReactNode }
    & (Pick<ComponentProps<typeof ResourceViews>, "layout" | "caption"> | {
      render: NonNullable<ComponentProps<typeof Collection>["children"]>
    })
) {
  const screen = useScreen()
  return (
    <>
      <div className="h-full overflow-auto inert:invisible" inert={!!screen.selected}>
        {screen.rows.length > 0 && props.children}
        <Collection {...screen}>
          {"render" in props ?
            props.render :
            ((rows) => (
              <ResourceViews
                caption={props.caption}
                page={screen.view.page}
                layout={props.layout}
                rows={rows}
                href={screen.href}
              />
            ))}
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
