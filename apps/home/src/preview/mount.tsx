/**
 * Where a route shows its preview. The build ships the preview as a bundle of its own, with its own React, so the
 * route hands it an element to render into instead of rendering its components.
 * @stability unstable
 * @since 0.0.1
 */
import { useEffect, useRef } from "react"

import type { Page } from "./root.tsx"
import type { Scenario } from "./scenarios.ts"

/**
 * Load the preview of `scenario` for `page` and render it here.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function PreviewMount({ scenario, page }: { readonly scenario: Scenario; readonly page: Page }) {
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let unmount: (() => void) | undefined
    let gone = false

    void import("./root.tsx").then(({ start }) => {
      if (gone || !container.current) return
      const root = start(container.current, scenario, page)
      unmount = () => root.unmount()
    })

    return () => {
      gone = true
      // In development both roots share one React, which cannot unmount a root while it commits another.
      if (unmount) queueMicrotask(unmount)
    }
  }, [scenario, page])

  return <div ref={container} className="contents" />
}
