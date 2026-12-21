/**
 * Stage changes locally so closing a dialog never applies half a configuration.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { CopyIcon, LayersIcon, PencilIcon, Trash2Icon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Slider } from "@envoyos/ui/slider"
import { lazy, Suspense, useEffect, useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { type Draft, templates } from "../../home/model/templates.ts"
import type { DesktopBoard } from "../hooks/useBoard.ts"
import { finishes, type Tile } from "../model/board.ts"
import { TileContent } from "./TileContent.tsx"
import { WidgetPreview } from "./WidgetPreview.tsx"

const WidgetEditor = lazy(() =>
  import("../../home/components/WidgetEditor.tsx").then((module) => ({ default: module.WidgetEditor }))
)

/** @internal */
export function SizePicker({ board, tile, change }: { board: DesktopBoard; tile: Tile; change: (t: Tile) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Widget size">
      {board.allowed(tile).map((size) => (
        <Button
          key={size}
          size="sm"
          variant={tile.size === size && !tile.width ? "primary" : "secondary"}
          aria-pressed={tile.size === size && !tile.width}
          onClick={() => change({ ...tile, size, width: undefined, height: undefined })}
        >
          {size.replace("x", " × ")}
        </Button>
      ))}
    </div>
  )
}

function Configure({ board, initial }: { board: DesktopBoard; initial: Tile }) {
  const [tile, change] = useState(initial)
  const [removing, confirm] = useState(board.removing)
  const original = board.original(tile.template)
  const close = () => board.select("")
  const locked = board.state.locked
  const others = board.tiles.filter((t) =>
    t.id !== tile.id && (!tile.stack || t.stack !== tile.stack) &&
    board.options(tile.template).some((size) => size === t.size)
  )
  const [join, choose] = useState("")
  const stacked = tile.stack && board.tiles.some((other) => other.id !== tile.id && other.stack === tile.stack)

  function save() {
    const target = others.find((t) => t.id === join)
    if (target) { if (!board.stack(tile, target)) return }
    else if (stacked && join !== "split") {
      const tiles = board.state.tiles.map((t) =>
        t.id === tile.id
          ? tile
          : t.stack === tile.stack
          ? { ...t, size: tile.size, rotate: tile.rotate, width: tile.width, height: tile.height }
          : t
      )
      if (!board.commit({ tiles })) return
    } else if (
      !board.patch(
        initial,
        join === "split"
          ? { ...tile, stack: undefined, x: undefined, y: undefined, phoneX: undefined, phoneY: undefined }
          : tile
      )
    ) return
    close()
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="max-w-[440px]">
        <DialogHeader>
          <DialogTitle>{removing ? "Remove " + board.title(tile) + "?" : "Widget settings"}</DialogTitle>
        </DialogHeader>
        {removing ?
          (
            <>
              <DialogBody>This removes this copy and its saved settings from your desktop.</DialogBody>
              <DialogFooter>
                <Button variant="secondary" onClick={() => confirm(false)}>Cancel</Button>
                <Button variant="danger" onClick={() => board.remove(initial)}>Remove widget</Button>
              </DialogFooter>
            </>
          ) :
          (
            <>
              <DialogBody className="grid grid-cols-1 gap-4 overscroll-contain text-[13px]">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="mr-auto min-w-0 truncate font-medium">{board.title(initial)}</div>
                  {(original?.source === "personal" || tile.template === "custom") && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        close()
                        if (tile.template === "custom") board.build(tile.id)
                        else board.edit(tile.template)
                      }}
                    >
                      <PencilIcon size={14} />Edit content
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      board.duplicate(initial)
                      close()
                    }}
                  >
                    <CopyIcon size={14} />Duplicate
                  </Button>
                </div>
                <div
                  aria-hidden
                  className="grid min-h-32 place-items-center overflow-hidden rounded-2xl bg-linear-to-br from-sky-300 via-indigo-400 to-orange-200 p-3 dark:from-sky-800 dark:via-indigo-900 dark:to-orange-700"
                >
                  <WidgetPreview tile={tile} board={board} live />
                </div>
                <TileContent tile={tile} board={board} sample configure={(settings) => change({ ...tile, settings })} />
                {tile.template === "custom" && (
                  <Input
                    aria-label="Widget title"
                    value={tile.title ?? ""}
                    maxLength={64}
                    onChange={(e) => change({ ...tile, title: e.target.value })}
                  />
                )}
                {!locked && (
                  <div className="grid gap-2">
                    <span>Size</span>
                    <SizePicker board={board} tile={tile} change={change} />
                  </div>
                )}
                <div className="flex items-center justify-between gap-4">
                  Appearance<Choice
                    label="Appearance"
                    value={tile.finish}
                    options={finishes.map((value) => ({ value, label: value }))}
                    onValueChange={(finish) => change({ ...tile, finish })}
                  />
                </div>
                {["Glass", "Tinted", "Monochrome"].includes(tile.finish) && (
                  <div className="grid grid-cols-[auto_1fr_42px] items-center gap-x-4 gap-y-2 text-xs text-fg-muted">
                    Opacity<Slider
                      thumbLabels={["Opacity"]}
                      value={tile.opacity}
                      onValueChange={(n) => change({ ...tile, opacity: Number(n) })}
                    />
                    <span>{tile.opacity}%</span>
                    Blur<Slider
                      thumbLabels={["Blur"]}
                      max={40}
                      value={tile.blur}
                      onValueChange={(n) => change({ ...tile, blur: Number(n) })}
                    />
                    <span>{tile.blur}px</span>
                  </div>
                )}
                {!locked && (stacked || others.length > 0) && (
                  <div className="grid gap-2 border-t border-hairline pt-3">
                    <span className="flex items-center gap-2">
                      <LayersIcon size={14} />Stack
                    </span>
                    <Choice
                      label="Stack with"
                      value={join}
                      onValueChange={choose}
                      options={[
                        { value: "", label: stacked ? "Keep stack" : "Standalone" },
                        ...stacked ? [{ value: "split", label: "Remove from stack" }] : [],
                        ...others.map((t) => ({ value: t.id, label: "Stack with " + board.title(t) }))
                      ]}
                    />
                    {stacked && join === "" && (
                      <Choice
                        label="Stack rotation"
                        value={tile.rotate ?? "Manual"}
                        onValueChange={(rotate) => change({ ...tile, rotate })}
                        options={[
                          { value: "Manual", label: "Swipe manually" },
                          { value: "Minute", label: "Every minute" },
                          { value: "Hourly", label: "Every hour" },
                          { value: "Activity", label: "When activity changes" }
                        ] as const}
                      />
                    )}
                  </div>
                )}
              </DialogBody>
              <DialogFooter>
                <Button variant="ghost" className="mr-auto text-danger" onClick={() => confirm(true)}>
                  <Trash2Icon size={14} />Remove…
                </Button>
                <Button variant="secondary" onClick={close}>Cancel</Button>
                <Button onClick={save}>Save</Button>
              </DialogFooter>
            </>
          )}
      </DialogContent>
    </Dialog>
  )
}

/** @internal */
export function WidgetDialogs({ board }: { board: DesktopBoard }) {
  const { selectedTile, message, notify } = board
  const entry = board.original(board.draft)
  const kind = Object.keys(templates).find((k) => k === board.draft) as Draft["kind"] | undefined
  const draft = entry?.source === "personal" ? entry.widget : kind ? { kind } : undefined
  useEffect(() => {
    if (!message) return
    const id = setTimeout(() => notify(""), 2600)
    return () => clearTimeout(id)
  }, [message, notify])
  return (
    <>
      {message && !board.editing && !board.builder && (
        <div
          role="status"
          className="pointer-events-none absolute inset-x-0 bottom-36 z-50 mx-auto w-fit max-w-[90%] rounded-full bg-panel px-4 py-2 shadow-menu"
        >
          {message}
        </div>
      )}
      {selectedTile && <Configure key={selectedTile.id} board={board} initial={selectedTile} />}
      {draft && (
        <Suspense fallback={null}>
          <WidgetEditor
            draft={draft}
            save={(widget) => {
              board.enable()
              board.classic.save(widget)
              board.notify(widget.name + " saved")
            }}
            close={() => board.edit("")}
            remove={board.classic.remove}
          />
        </Suspense>
      )}
    </>
  )
}
