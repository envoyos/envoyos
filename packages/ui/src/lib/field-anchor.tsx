/**
 * Shares a field shell's element with the popup that opens from it, so the popup anchors to the whole field, as
 * wide as it, rather than to the inner input that has focus.
 * @stability unstable
 * @since 0.0.1
 */
import { createContext, type ReactNode, use, useMemo, useState } from "react"

/**
 * The field shell a popup anchors to. `field` is `null` until the shell mounts.
 * @stability unstable
 * @category popups
 * @since 0.0.1
 */
export interface FieldAnchor {
  readonly field: HTMLDivElement | null
  /** A ref callback for the field shell. */
  readonly setField: (element: HTMLDivElement | null) => void
}

const FieldAnchorContext = createContext<FieldAnchor | null>(null)

/**
 * Holds one field shell for the tree below it. Put it around a picker's root; the shell takes `setField` as its ref
 * and the popup passes `field` as its anchor.
 * @stability unstable
 * @category popups
 * @since 0.0.1
 */
export function FieldAnchorProvider({ children }: { readonly children: ReactNode }) {
  const [field, setField] = useState<HTMLDivElement | null>(null)
  const anchor = useMemo(() => ({ field, setField }), [field])

  return <FieldAnchorContext value={anchor}>{children}</FieldAnchorContext>
}

/**
 * The nearest `FieldAnchorProvider`'s shell, or `null` outside one, in which case the popup keeps its default anchor.
 * @stability unstable
 * @category popups
 * @since 0.0.1
 */
export function useFieldAnchor(): FieldAnchor | null {
  return use(FieldAnchorContext)
}
