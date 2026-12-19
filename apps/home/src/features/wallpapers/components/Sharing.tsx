/**
 * Package a snapshot of the current artwork and controls. Never transfer device permissions.
 * @stability unstable
 * @since 0.0.1
 */
import type { Manifest, Values } from "@envoyos/protocol/Wallpaper"
import { Button } from "@envoyos/ui/button"
import { CopyIcon, DownloadIcon, ShareIcon } from "@envoyos/ui/icons"
import { Effect } from "effect"
import { useState } from "react"

import type { useMotion } from "../../home/components/WallpaperPicker.tsx"
import type { Card, Preferences } from "../model/catalog.ts"
import { archive } from "../model/packages.ts"
import type { Artwork } from "../model/storage.ts"
import { useControls } from "../web/Properties.tsx"

function customized(item: Artwork, values: Values) {
  if (!item.manifest.settings) return item

  const settings = Object.fromEntries(
    Object.entries(item.manifest.settings).map((
      [key, field]
    ) => [key, { ...field, default: values[key] ?? field.default }])
  ) as NonNullable<Manifest["settings"]>

  return { ...item, manifest: { ...item.manifest, settings } }
}

function download(file: File) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

/** @internal */
export function Sharing(
  { card, library, motion }: { card: Card; library: Preferences["library"]; motion: ReturnType<typeof useMotion> }
) {
  const { values } = useControls(card.custom)
  const [message, notice] = useState("")
  const { run, busy } = library

  function send(action: "Export" | "Share" | "Duplicate") {
    notice("")
    run(Effect.gen(function*() {
      const source: Artwork = card.custom
        ? customized(card.custom, values)
        : yield* (yield* Effect.promise(() => import("../model/builtins.tsx"))).portable(card.original!, motion.layers)

      if (action === "Duplicate") {
        const copy: Artwork = {
          ...source,
          id: "wall-" + crypto.randomUUID(),
          manifest: { ...source.manifest, name: card.name.slice(0, 90) + " copy" }
        }
        delete copy.remote

        yield* library.store(copy)
        return
      }

      const file = yield* archive(source)

      if (action === "Share") {
        if (navigator.canShare?.({ files: [file] })) {
          yield* Effect.tryPromise(() => navigator.share({ files: [file], title: card.name })).pipe(
            Effect.catch((error) =>
              error.cause instanceof DOMException && error.cause.name === "AbortError"
                ? Effect.void
                : Effect.fail("Couldn’t share this file. Use Export to save a copy.")
            )
          )
          return
        }
        notice("Downloaded a package to share. Your browser doesn’t support direct file sharing.")
      }

      download(file)
    }))
  }

  return (
    <>
      <Button variant="ghost" disabled={busy} onClick={() => send("Export")}>
        <DownloadIcon />Export
      </Button>
      <Button variant="ghost" disabled={busy} onClick={() => send("Share")}>
        <ShareIcon />Share
      </Button>
      <Button variant="ghost" disabled={busy} onClick={() => send("Duplicate")}>
        <CopyIcon />Duplicate
      </Button>
      {message && <p className="w-full text-xs text-fg-muted" role="status">{message}</p>}
    </>
  )
}
