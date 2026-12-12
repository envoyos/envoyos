/**
 * Resource view.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps } from "react"
import { useScreen } from "../../shell/screens/Screen.tsx"
import { Collection } from "../components/Collection.tsx"
import { ResourceViews } from "../components/ResourceViews.tsx"

/**
 * Apply the layout selected by this resource route.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ResourceScreen({ layout }: Pick<ComponentProps<typeof ResourceViews>, "layout">) {
  const screen = useScreen()
  return (
    <Collection {...screen}>
      {(rows) => <ResourceViews page={screen.view.page} layout={layout} rows={rows} href={screen.href} />}
    </Collection>
  )
}
