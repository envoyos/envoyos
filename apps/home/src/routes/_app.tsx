/**
 * The signed-in layout of every Home page but `/auth`. It runs the preview gate once for its pages. Each page renders
 * in `Session`, which reads the session.
 * @stability unstable
 * @since 0.0.1
 */
import { previewState } from "@envoyos/react-host/Preview"
import { createFileRoute, Outlet, useMatches } from "@tanstack/react-router"

import { PreviewMount } from "../preview/mount.tsx"
import type { Page } from "../preview/root.tsx"
import { previewApp, type Scenario, scenarios } from "../preview/scenarios.ts"

declare module "@tanstack/react-router" {
  interface StaticDataRouteOption {
    /** The preview page that stands in for this page behind `?preview`. */
    readonly preview?: Page
  }
}

/**
 * The layout route. It stays in the entry with `/auth`'s gate, which reads the same modules, so splitting it would only
 * add a chunk to every page.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app")({ component: AppLayout, codeSplitGroupings: [["loader"]] })

function AppLayout() {
  const page = useMatches({ select: (matches) => matches.at(-1)?.staticData.preview })
  // The gate returns one of the names it was given. Only `/` drops the preview when other parameters appear.
  const scenario = page ? previewState(previewApp, scenarios, page !== "home") as Scenario | null : null

  // The preview and its made-up world load only behind `?preview`.
  if (scenario && page) return <PreviewMount scenario={scenario} page={page} />
  if (import.meta.env.DEV && location.hostname === "localhost") {
    return (
      <main className="grid min-h-dvh place-items-center">
        <a href="?preview">Preview Home</a>
      </main>
    )
  }

  return <Outlet />
}
