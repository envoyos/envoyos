/**
 * Widget packages live in this browser's storage. Reading a ZIP only inspects it: nothing installs until the owner
 * agrees.
 * @stability unstable
 * @since 0.0.1
 */
import type { Manifest } from "@envoyos/protocol/Wallpaper"
import { defaultFormatSettings, makeFormat } from "@envoyos/ui/format"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { deviceStorage } from "../../wallpapers/model/storage.ts"

// Byte sizes do not depend on the owner's clock, so the default settings suffice.
const format = makeFormat(defaultFormatSettings)

/**
 * A widget package installed on this device, with its unpacked files and the ZIP it came from.
 * @internal
 */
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
  const [{ unpackWidgetAsync }, { widgetBytes }] = yield* Effect.tryPromise({
    try: () => Promise.all([import("@envoyos/protocol/AsyncArchive"), import("@envoyos/protocol/WidgetArchive")]),
    catch: () => "Couldn’t open the widget reader. Reload and try again."
  })

  if (file.size > widgetBytes) return yield* Effect.fail("Choose a ZIP under " + format.bytes(widgetBytes) + ".")

  const buffer = yield* Effect.tryPromise({
    try: () => file.arrayBuffer(),
    catch: () => "Couldn’t read that file. Try another ZIP."
  })

  const { localAsset } = yield* Effect.tryPromise({
    try: () => import("../../wallpapers/model/packages.ts"),
    catch: () => "Couldn’t load package support. Reload and try again."
  })

  const { manifest, description, files } = yield* unpackWidgetAsync(
    new Uint8Array(buffer),
    file.name.replace(/\.[^.]+$/, "")
  ).pipe(Effect.mapError((error) => error.message.slice(0, 180)))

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
  } satisfies LocalWidget
})

const storageOf = (scope: string) => deviceStorage<LocalWidget>(scope, "widgets")

/**
 * Read the widgets installed for a scope.
 * @internal
 */
export const listWebWidgetsAtom = Atom.family((scope: string) =>
  Atom.fn((_: void) => storageOf(scope).list).pipe(Atom.setIdleTTL(0))
)

/**
 * Unpack a chosen ZIP for review. Fails with the message to show.
 * @internal
 */
export const inspectWebWidgetAtom = Atom.fn(inspect).pipe(Atom.setIdleTTL(0))

/**
 * Install a reviewed widget.
 * @internal
 */
export const installWebWidgetAtom = Atom.family((scope: string) =>
  Atom.fn((item: LocalWidget) => storageOf(scope).save(item).pipe(Effect.asVoid)).pipe(Atom.setIdleTTL(0))
)

/**
 * Uninstall a widget.
 * @internal
 */
export const removeWebWidgetAtom = Atom.family((scope: string) =>
  Atom.fn((id: string) => storageOf(scope).remove(id).pipe(Effect.asVoid)).pipe(Atom.setIdleTTL(0))
)

/**
 * Save a widget marked quarantined. Each runs on its own, beside any install or removal.
 * @internal
 */
export const quarantineWebWidgetAtom = Atom.family((scope: string) =>
  Atom.fn((item: LocalWidget) => storageOf(scope).save(item).pipe(Effect.asVoid), { concurrent: true }).pipe(
    Atom.setIdleTTL(0)
  )
)
