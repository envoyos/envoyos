/**
 * The active route reads the collection owned by the mounted Console session.
 * @stability unstable
 * @since 0.0.1
 */
import { createContext } from "react"
import type { Page } from "../features/shell/model/pages.ts"
import type { bind } from "../lib/atomRegistry.ts"
import type { Change } from "../lib/recordActions.ts"
import type { Entry, View } from "../lib/records.ts"

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Screen {
  notify: (message: string) => void
  act: (action: Change["action"], row: Entry) => void
  close: () => void
  operator: ReturnType<typeof bind>
  pending: boolean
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
