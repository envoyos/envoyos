/**
 * The active route reads the collection owned by the mounted Console session.
 * @stability unstable
 * @since 0.0.1
 */
import { createContext, use } from "react"
import type { bind } from "../../../lib/atomRegistry.ts"
import type { Entry, View } from "../../records/model/records.ts"
import type { Page } from "../model/pages.ts"

interface Screen {
  operator: ReturnType<typeof bind>
  rows: ReadonlyArray<Entry>
  selected: Entry | undefined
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
