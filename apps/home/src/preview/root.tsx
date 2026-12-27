/**
 * The preview entry. It renders the page's preview, the desktop at `/`, the account flow at `/auth`, the intent
 * page at `/intent/<id>` or the timeline at `/activity`, beside the panel. The page loads this module only behind `?preview`, through `mount.tsx`.
 * @stability unstable
 * @since 0.0.1
 */
import { Suspense } from "react"
import { createRoot, type Root } from "react-dom/client"

import { AccountPreview, ActivityPreview, DesktopPreview, IntentPreview, SetupPreview } from "./entry.tsx"
import type { Scenario } from "./scenarios.ts"

/**
 * A page that has a preview.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Page = "home" | "auth" | "intent" | "activity" | "setup"

/**
 * Start the preview of `scenario` for `page` in `container`, and return its root. The build bundles this module on
 * its own, so it is an entry point with its own React.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const start = (container: HTMLElement, scenario: Scenario, page: Page): Root => {
  const root = createRoot(container)

  root.render(
    <Suspense fallback={null}>
      {page === "auth" ?
        <AccountPreview scenario={scenario} /> :
        page === "intent" ?
        <IntentPreview scenario={scenario} id={location.pathname.split("/").pop() ?? ""} /> :
        page === "activity" ?
        <ActivityPreview scenario={scenario} /> :
        page === "setup" ?
        <SetupPreview scenario={scenario} /> :
        <DesktopPreview scenario={scenario} />}
    </Suspense>
  )

  return root
}
