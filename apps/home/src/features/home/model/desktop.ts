/**
 * The desktop layout: icons, folders, names, cells and the dock, saved as one Home preference.
 * @stability unstable
 * @since 0.0.1
 */
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { usePreference } from "@envoyos/react/Access"
import { installation } from "@envoyos/react/Branding"
import { Schema } from "effect"
import { useMemo, useState } from "react"

import { picture } from "./artwork.ts"

/**
 * An application or folder icon on the desktop.
 * @internal
 */
export interface App {
  id: string
  name: string
  href: string
  /** The application behind an installed app, which picks its tile. An installation may use another `id`. */
  slug?: string | undefined
  src?: string | undefined
  folder?: boolean
}

const layout = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({ id: Schema.String, name: Schema.String, href: Schema.String, folder: Schema.Boolean })
  ),
  parents: Schema.Record(Schema.String, Schema.String),
  names: Schema.Record(Schema.String, Schema.String),
  cells: Schema.Record(Schema.String, Schema.Number),
  dock: Schema.Array(Schema.String),
  hidden: Schema.Array(Schema.String)
})

const initial = { items: [], parents: {}, names: {}, cells: {}, dock: [], hidden: [] }

/**
 * What `AppArtwork` draws the app's tile for.
 * @internal
 */
export const tileOf = (app: App) => app.folder ? "folder" : app.slug ?? app.id

/**
 * The link as an `http:` or `https:` URL without credentials, or `""` when it is anything else.
 * @internal
 */
export function safeLink(value: string) {
  const url = URL.parse(value)

  return url && (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password
    ? url.href
    : ""
}

/**
 * The owner's desktop: installed apps merged with saved shortcuts and folders, and the actions that change them.
 * @internal
 */
export function useDesktop(preview: boolean, installed: Array<App>) {
  const scope = useHomeScope()
  const [saved, write] = usePreference("home.v2.layout", "", "json")
  const [icons, refresh] = useState<Record<string, string>>({})
  const current: typeof layout.Type = useMemo(() => {
    const state = Schema.decodeUnknownOption(Schema.fromJsonString(layout))(saved)

    return state._tag === "Some" ? state.value : initial
  }, [saved])

  function update(next: Partial<typeof layout.Type>) {
    write(JSON.stringify({ ...current, ...next }))
  }

  const entries = [...installed, ...current.items.filter((item) => item.folder || safeLink(item.href))]
  const ids = entries.map((item) => item.id).join("\n")
  // Custom icons live in browser storage. Read each once per set of apps, not on every desktop render.
  const pictures = useMemo(
    () => new Map(ids.split("\n").map((id) => [id, picture("icon." + id, preview, scope)])),
    [ids, preview, scope]
  )
  const apps = entries.map((item: App) => ({
    ...item,
    name: current.names[item.id] || item.name,
    src: (icons[item.id] ?? pictures.get(item.id)) || item.src
  }))
  const [favorite] = usePreference(
    preview ? "home.demo.v1.favorite" : "home.v1.favorite",
    installation?.defaultApp ?? "console"
  )
  const ordered = installed.toSorted((a, b) => Number(b.id === favorite) - Number(a.id === favorite))
  const dockIds = current.dock.length ? current.dock : ordered.map((a) => a.id)
  const dock = dockIds.flatMap((id) => apps.filter((app) => app.id === id && !app.folder))

  function pin(id: string) {
    const ids = dockIds.filter((key) => key !== id)

    update({ dock: dock.slice(0, 5).some((app) => app.id === id) ? (ids.length ? ids : [""]) : [id, ...ids] })
  }

  function reorder(from: string, to: string) {
    const ids = [...dockIds]
    const index = ids.indexOf(to)

    if (index < 0 || !apps.some((a) => a.id === from && !a.folder)) return
    const next = ids.filter((id) => id !== from)

    next.splice(index, 0, from)
    update({ dock: next })
  }

  return {
    apps,
    dock,
    pin,
    reorder,
    layout: current,
    update,
    refreshIcon: (id: string, value: string) => refresh((old) => ({ ...old, [id]: value }))
  }
}

/**
 * What `useDesktop` returns.
 * @internal
 */
export type Desktop = ReturnType<typeof useDesktop>
