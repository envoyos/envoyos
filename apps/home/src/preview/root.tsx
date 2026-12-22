/**
 * The preview entry. It renders the page's preview, the desktop at `/` or the account flow at `/auth`, beside the
 * panel. The page loads this module only behind `?preview`, through `mount.tsx`.
 * @stability unstable
 * @since 0.0.1
 */
import { Suspense } from "react"
import { createRoot, type Root } from "react-dom/client"

import { AccountPreview, DesktopPreview } from "./entry.tsx"
import type { Scenario } from "./scenarios.ts"

/**
 * Start the preview of `scenario` for `page` in `container`, and return its root. The build bundles this module on
 * its own, so it is an entry point with its own React.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const start = (container: HTMLElement, scenario: Scenario, page: "home" | "auth"): Root => {
  const root = createRoot(container)

  root.render(
    <Suspense fallback={null}>
      {page === "auth" ? <AccountPreview scenario={scenario} /> : <DesktopPreview scenario={scenario} />}
    </Suspense>
  )

  return root
}
