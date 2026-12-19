import { useHomeScope } from "@envoyos/react-host/Preferences"
import { useEffect, useState } from "react"

const titles = new Map([
  ["gallery", "Widget gallery"],
  ["wallpapers", "Wallpapers"],
  ["launcher", "Applications"],
  ["settings", "Personalization"],
  ["about", "About this workspace"],
  ["activity", "Activity"],
  ["folder", "Folder"],
  ["shortcuts", "Edit shortcut"]
])

/** @internal */
export function usePanels(scenario: string | null, folders: ReadonlySet<string>) {
  const scope = useHomeScope()
  const key = scenario ? "home.preview.windows." + scenario : "home.windows." + scope
  const [order, set] = useState<Array<string>>(() => {
    if (scenario === "widgets") return ["gallery"]
    if (scenario === "wallpapers") return ["wallpapers"]
    if (scenario && ["activity", "offline", "loading", "empty"].includes(scenario)) return ["activity"]
    try {
      return [...new Set((sessionStorage.getItem(key) ?? "").split(",").filter((id) => titles.has(id)))]
    } catch {
      return []
    }
  })
  const [hidden, minimize] = useState<Array<string>>([])
  const [folder, openFolder] = useState<string | null>(null)
  const [editing, edit] = useState<{ id: string; parent: string | null }>({ id: "", parent: null })
  const windows = order.filter((id) => id !== "folder" || folder && folders.has(folder))
    .map((id) => ({ id, title: titles.get(id) ?? id }))
  const visible = windows.filter((w) => !hidden.includes(w.id))
  useEffect(() => {
    try {
      sessionStorage.setItem(
        key,
        visible.filter((w) => w.id !== "folder" && w.id !== "shortcuts").map((w) => w.id).join(",")
      )
    } catch {
      // Session restore is optional when storage is blocked.
    }
  }, [key, order, hidden])
  function show(id: string) {
    if (id.startsWith("new:")) return editItem(id)
    if (!titles.has(id)) return
    minimize((current) => current.includes(id) ? current.filter((w) => w !== id) : current)
    set((current) => current.at(-1) === id ? current : [...current.filter((w) => w !== id), id])
  }
  function close(id: string) {
    set((current) => current.filter((w) => w !== id))
  }
  function editItem(id: string, parent: string | null = null) {
    edit({ id, parent })
    show("shortcuts")
  }
  return {
    show,
    order,
    windows,
    visible,
    close,
    editing,
    editItem,
    folder,
    openFolder: (id: string) => {
      openFolder(id || null)
      if (!id) close("folder")
      show(id ? "folder" : "launcher")
    },
    minimize: (id: string) => minimize((current) => [...current, id]),
    hide: () => minimize(order)
  }
}
