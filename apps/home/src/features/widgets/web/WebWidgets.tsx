/**
 * Device-scoped package library. Import only reads a ZIP. Installation requires consent.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { FileInput } from "@envoyos/ui/file-input"
import { useFormat } from "@envoyos/ui/format-provider"
import { IconButton } from "@envoyos/ui/icon-button"
import { Boxes, DownloadIcon, PlusIcon, Trash2Icon, UploadIcon } from "@envoyos/ui/icons"
import { useRef, useState } from "react"

import type { LocalWidget } from "../atoms/webWidgets.ts"
import type { useWebWidgets } from "./useWebWidgets.ts"

export { useWebWidgets } from "./useWebWidgets.ts"
export { WebCard, WebSettings } from "./WebCard.tsx"

// `widgetBytes` from `@envoyos/protocol/WidgetArchive`. Importing it would load the archive reader with the gallery.
const widgetBytes = 4 * 1024 * 1024

function download(item: LocalWidget) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(item.original)
  link.download = item.name.replace(/[^\p{L}\p{N} _-]/gu, "_") + ".zip"
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

/** @internal */
export function WebLibrary({ library, add }: { library: ReturnType<typeof useWebWidgets>; add: (id: string) => void }) {
  const chooser = useRef<HTMLInputElement>(null)
  const [pending, review] = useState<LocalWidget>()
  const [deleting, confirm] = useState("")
  const { items, busy, error, ready } = library
  const limit = items.length >= 16
  const format = useFormat()

  return (
    <section className="space-y-4 text-[13px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-medium">Web widgets</h3>
          <p className="mt-1 text-xs text-fg-muted">
            {limit
              ? "Remove a package to install another."
              : "Import a ZIP up to " + format.bytes(widgetBytes) + ". Packages stay on this device."}
          </p>
        </div>
        <FileInput
          ref={chooser}
          hidden
          aria-label="Import web widget"
          accept=".zip,.envoywidget"
          disabled={busy || !ready || limit}
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ""
            if (!file) return

            review(undefined)
            confirm("")
            library.inspectFile(file, review)
          }}
        />
        <Button
          variant="secondary"
          size="sm"
          disabled={busy || !ready || limit}
          onClick={() => chooser.current?.click()}
        >
          <UploadIcon /> Import ZIP
        </Button>
      </div>
      {error && <p role="alert" className="text-danger">{error}</p>}
      {pending && (
        <div className="space-y-3 rounded-xl border border-hairline bg-hover p-4 wrap-anywhere">
          <div>
            <h4 className="font-medium">Install {pending.name}?</h4>
            <p className="text-xs text-fg-muted">{pending.manifest.author}, version {pending.manifest.version}</p>
          </div>
          {pending.description && <p>{pending.description}</p>}
          <p className="text-xs text-fg-muted">
            Only install code you trust. This widget runs JavaScript in an isolated frame. It can see its settings and
            anything you type inside it. Home blocks its network requests and turns it off if it tries to leave its
            frame. Keep passwords and private information out of widgets.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={busy}
              size="sm"
              onClick={() =>
                library.install(pending, (id) => {
                  review(undefined)
                  add(id)
                })}
            >
              Install and add
            </Button>
            <Button disabled={busy} size="sm" variant="ghost" onClick={() => review(undefined)}>Cancel</Button>
          </div>
        </div>
      )}
      {!pending && ready && !items.length && (
        <div className="grid justify-items-center gap-2 rounded-xl border border-dashed border-hairline px-5 py-10 text-center">
          <Boxes size={26} className="text-icon" />
          <p className="font-medium">Bring your own widget</p>
          <p className="max-w-80 text-xs text-fg-muted">
            Zip an index.html file with its styles and scripts. Include widget.json to add custom controls.
          </p>
        </div>
      )}
      <div className="divide-y divide-hairline">
        {items.map((item) => (
          <div key={item.id} className="flex flex-wrap items-center gap-2 py-3">
            <div className="mr-auto min-w-0 flex-1 basis-36 wrap-anywhere">
              <h4 className="font-medium">{item.name}</h4>
              <p className="text-xs text-fg-muted">{item.description || item.manifest.author}</p>
            </div>
            {deleting === item.id ?
              (
                <>
                  <p className="w-full text-xs">Remove this package and all its widgets from this desktop?</p>
                  <Button disabled={busy} size="sm" variant="secondary" onClick={() => library.remove(item.id)}>
                    Remove package
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => confirm("")}>Cancel</Button>
                </>
              ) :
              (
                <div className="flex items-center gap-1">
                  <IconButton aria-label={"Export " + item.name} onClick={() => download(item)}>
                    <DownloadIcon size={15} />
                  </IconButton>
                  <IconButton aria-label={"Remove " + item.name} onClick={() => confirm(item.id)}>
                    <Trash2Icon size={15} />
                  </IconButton>
                  <Button size="sm" variant="secondary" onClick={() => add(item.id)}>
                    <PlusIcon />Add
                  </Button>
                </div>
              )}
          </div>
        ))}
      </div>
    </section>
  )
}
