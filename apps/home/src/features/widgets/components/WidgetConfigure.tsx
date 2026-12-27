/**
 * The widget size picker and the Configure dialog. They stage changes locally, so closing the dialog never applies half
 * a configuration.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { CopyIcon, PencilIcon, Trash2Icon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Slider } from "@envoyos/ui/slider"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { Choices } from "../../home/components/Choices.tsx"
import type { DesktopBoard } from "../hooks/useBoard.ts"
import { finishes, type Tile } from "../model/board.ts"
import { TileSettings } from "./TileSettings.tsx"
import { mat, WidgetPreview } from "./WidgetPreview.tsx"

/** @internal */
export function SizePicker({ board, tile, change }: { board: DesktopBoard; tile: Tile; change: (t: Tile) => void }) {
  return (
    <Choices
      name="Widget size"
      // A size the owner dragged is none of the fixed ones.
      value={tile.width ? "" : tile.size}
      options={board.allowed(tile).map((size) => ({ value: size, label: size.replace("x", " × ") }))}
      change={(size) => change({ ...tile, size, width: undefined, height: undefined })}
    />
  )
}

/** @internal */
export function Configure({ board, initial }: { board: DesktopBoard; initial: Tile }) {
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
      <DialogContent className="sm:w-[480px]">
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
                  <div className="me-auto min-w-0 truncate font-medium text-ink">{board.title(initial)}</div>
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
                  className={"grid min-h-40 place-items-center overflow-hidden rounded-xl p-3 " + mat}
                >
                  <WidgetPreview tile={tile} board={board} live />
                </div>
                <SettingsList aria-label="Widget settings">
                  {tile.template === "custom" && (
                    <SettingsRow title="Title">
                      <Input
                        className="w-52"
                        aria-label="Widget title"
                        value={tile.title ?? ""}
                        maxLength={64}
                        onChange={(e) => change({ ...tile, title: e.target.value })}
                      />
                    </SettingsRow>
                  )}
                  <TileSettings tile={tile} board={board} configure={(settings) => change({ ...tile, settings })} />
                  {!locked && (
                    <SettingsRow title="Size">
                      <SizePicker board={board} tile={tile} change={change} />
                    </SettingsRow>
                  )}
                  <SettingsRow title="Appearance">
                    <Choice
                      label="Appearance"
                      value={tile.finish}
                      options={finishes.map((value) => ({ value, label: value }))}
                      onValueChange={(finish) => change({ ...tile, finish })}
                    />
                  </SettingsRow>
                  {["Glass", "Tinted", "Monochrome"].includes(tile.finish) && (
                    <>
                      <SettingsRow title="Opacity">
                        <Slider
                          className="w-32"
                          thumbLabels={["Opacity"]}
                          value={tile.opacity}
                          onValueChange={(n) => change({ ...tile, opacity: Number(n) })}
                        />
                        <span className="w-10 text-end text-xs text-fg-muted tabular-nums">{tile.opacity}%</span>
                      </SettingsRow>
                      <SettingsRow title="Blur">
                        <Slider
                          className="w-32"
                          thumbLabels={["Blur"]}
                          max={40}
                          value={tile.blur}
                          onValueChange={(n) => change({ ...tile, blur: Number(n) })}
                        />
                        <span className="w-10 text-end text-xs text-fg-muted tabular-nums">{tile.blur}px</span>
                      </SettingsRow>
                    </>
                  )}
                  {!locked && (stacked || others.length > 0) && (
                    <SettingsRow title="Stack">
                      <Choice
                        label="Stack with"
                        className="max-w-56"
                        value={join}
                        onValueChange={choose}
                        options={[
                          { value: "", label: stacked ? "Keep stack" : "On its own" },
                          ...stacked ? [{ value: "split", label: "Remove from stack" }] : [],
                          ...others.map((t) => ({ value: t.id, label: "Stack with " + board.title(t) }))
                        ]}
                      />
                    </SettingsRow>
                  )}
                  {!locked && stacked && join === "" && (
                    <SettingsRow title="Show the next widget">
                      <Choice
                        label="Stack rotation"
                        value={tile.rotate ?? "Manual"}
                        onValueChange={(rotate) => change({ ...tile, rotate })}
                        options={[
                          { value: "Manual", label: "When I swipe" },
                          { value: "Minute", label: "Every minute" },
                          { value: "Hourly", label: "Every hour" },
                          { value: "Activity", label: "When activity changes" }
                        ] as const}
                      />
                    </SettingsRow>
                  )}
                </SettingsList>
              </DialogBody>
              <DialogFooter>
                <Button variant="ghost" className="me-auto text-danger-fg" onClick={() => confirm(true)}>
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
