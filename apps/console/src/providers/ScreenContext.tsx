/**
 * The active route's URL state and links, and the mounted Console session.
 * @stability unstable
 * @since 0.0.1
 */
import { createContext } from "react"
import type { Page } from "../features/shell/model/pages.ts"
import type { bind } from "../lib/atomRegistry.ts"
import type { View } from "../lib/routeView.ts"

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Screen {
  notify: (message: string) => void
  close: () => void
  operator: ReturnType<typeof bind>
  view: View
  name: string
  href: (page: Page, id?: string, before?: string) => string
}

/**
 * @stability unstable
 * @category context
 * @since 0.0.1
 */
export const ScreenContext = createContext<Screen | null>(null)
