/**
 * Device-scoped package library. Import only reads a ZIP. Installation requires consent.
 * @stability unstable
 * @since 0.0.1
 */
import type { Manifest } from "@envoyos/protocol/Wallpaper"
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { Effect, Fiber } from "effect"
import { useEffect, useMemo, useState } from "react"

import { deviceStorage } from "../../wallpapers/model/storage.ts"

/** @internal */
export interface LocalWidget {
  id: string
  name: string
  description: string
  manifest: Manifest
  files: ReadonlyMap<string, Blob>
  original: File
  /** Set when the package navigated its frame. Only a reinstall, which creates a new ID, clears it. */
  quarantined?: boolean
}

const inspect = Effect.fnUntraced(function*(file: File) {
  const { unpackWidget, widgetBytes } = yield* Effect.tryPromise({
    try: () => import("@envoyos/protocol/WidgetArchive"),
    catch: () => "Couldn’t open the widget reader. Reload and try again."
  })

  if (file.size > widgetBytes) return yield* Effect.fail("Choose a ZIP under 4 MiB.")

  const buffer = yield* Effect.tryPromise({
    try: () => file.arrayBuffer(),
    catch: () => "Couldn’t read that file. Try another ZIP."
  })

  const { localAsset } = yield* Effect.tryPromise({
    try: () => import("../../wallpapers/model/packages.ts"),
    catch: () => "Couldn’t load package support. Reload and try again."
  })

  return yield* Effect.try({
    try: (): LocalWidget => {
      const { manifest, description, files } = unpackWidget(new Uint8Array(buffer), file.name.replace(/\.[^.]+$/, ""))
      const assets = new Map<string, Blob>()

      for (const [path, content] of Object.entries(files)) {
        if (path !== "widget.json") assets.set(path, localAsset(path, content))
      }

      return {
        id: "web-" + crypto.randomUUID(),
        name: manifest.name,
        description,
        manifest,
        files: assets,
        original: file
      }
    },
    catch: (e) => e instanceof Error ? e.message.slice(0, 180) : "Choose a valid widget package."
  })
})

/** @internal */
export function useWebWidgets(onRemove?: (id: string) => void) {
  const scope = useHomeScope()
  const storage = useMemo(() => deviceStorage<LocalWidget>(scope, "widgets"), [scope])
  const [catalog, update] = useState<{ scope: string; items: ReadonlyArray<LocalWidget> }>()
  const [error, report] = useState("")
  const [busy, working] = useState(false)
  const items = catalog?.scope === scope ? catalog.items : []

  useEffect(() => {
    report("")
    const task = Effect.runFork(storage.list.pipe(
      Effect.match({
        onFailure: report,
        onSuccess: (installed) => update({ scope, items: installed })
      })
    ))

    return () => {
      Effect.runFork(Fiber.interrupt(task))
    }
  }, [scope, storage])

  function run(job: Effect.Effect<void, string>) {
    if (busy) return

    working(true)
    report("")
    Effect.runFork(job.pipe(
      Effect.catch((reason) => Effect.sync(() => report(reason))),
      Effect.ensuring(Effect.sync(() => working(false)))
    ))
  }

  function install(item: LocalWidget, add: (id: string) => void) {
    run(Effect.gen(function*() {
      yield* storage.save(item)

      update({ scope, items: [item, ...items] })
      add(item.id)
    }))
  }

  function remove(id: string) {
    run(Effect.gen(function*() {
      yield* storage.remove(id)

      update({ scope, items: items.filter((item) => item.id !== id) })
      onRemove?.(id)
    }))
  }

  function quarantine(id: string) {
    const item = items.find((widget) => widget.id === id)
    if (!item || item.quarantined) return

    const next = { ...item, quarantined: true }

    update({ scope, items: items.map((widget) => widget.id === id ? next : widget) })
    Effect.runFork(storage.save(next).pipe(Effect.catch((reason) => Effect.sync(() => report(reason)))))
  }

  function inspectFile(file: File, review: (item: LocalWidget) => void) {
    run(inspect(file).pipe(Effect.tap((item) => Effect.sync(() => review(item))), Effect.asVoid))
  }

  return { items, busy, error, ready: catalog?.scope === scope, install, remove, quarantine, inspectFile }
}
