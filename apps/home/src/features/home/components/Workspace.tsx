import { createContext, useContext, useState } from "react"
import type { Panel } from "./DesktopMenu.tsx"

/** @internal */
export function useWorkspace(initial: Panel | null) {
  const [order, setOrder] = useState<Array<Panel>>(initial ? [initial] : [])
  const [hidden, setHidden] = useState<Array<Panel>>([])
  const [restoring, setRestoring] = useState<Panel | null>(null)
  const front = order.findLast((name) => !hidden.includes(name))
  function show(name: Panel) {
    setRestoring(hidden.includes(name) ? name : null)
    setOrder((items) => items.at(-1) === name ? items : [...items.filter((item) => item !== name), name])
    setHidden((items) => items.filter((item) => item !== name))
  }
  function close(name: Panel) {
    setHidden((items) => items.filter((item) => item !== name))
    setOrder((items) => items.filter((item) => item !== name))
  }
  return {
    order,
    hidden,
    front,
    restoring,
    show,
    close,
    minimize: (name: Panel) => setHidden((items) => [...items.filter((item) => item !== name), name]),
    hide: () => setHidden(order)
  }
}

/** @internal */
export const Workspace = createContext<ReturnType<typeof useWorkspace> | null>(null)

/** @internal */
export function useWindows() {
  const value = useContext(Workspace)
  if (!value) throw new Error("Desktop windows need a workspace")
  return value
}
