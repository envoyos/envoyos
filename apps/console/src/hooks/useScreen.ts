import { use } from "react"
import { ScreenContext } from "../providers/ScreenContext.tsx"

/**
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useScreen() {
  const screen = use(ScreenContext)
  if (!screen) throw new Error("Console screen rendered outside the workspace")

  return screen
}
