/**
 * Read the mounted Console screen.
 * @stability unstable
 * @since 0.0.1
 */
import { use } from "react"

import { ScreenContext } from "../providers/ScreenContext.tsx"

/**
 * The current screen's view, links, session and toasts. Throws outside the workspace, where no screen exists.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useScreen() {
  const screen = use(ScreenContext)
  if (!screen) throw new Error("Console screen rendered outside the workspace")

  return screen
}
