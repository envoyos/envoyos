/**
 * The catch-all page inside the signed-in layout.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { UnknownPage } from "../../features/shell/screens/UnknownPage.tsx"

/**
 * Any path no page answers, so a mistyped link stays inside the shell.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/$")({
  staticData: { page: "overview" },
  component: UnknownPage
})
