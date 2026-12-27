/**
 * Both editors use the public layout schema. Editing never mutates a mounted widget.
 * @stability unstable
 * @since 0.0.1
 */
import { type Layout, Snapshot } from "@envoyos/sdk/Widgets"
import { Button } from "@envoyos/ui/button"
import { IconButton } from "@envoyos/ui/icon-button"
import { ArrowUpIcon, ChevronLeftIcon, PlusIcon, Trash2Icon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { NumberInput } from "@envoyos/ui/number-input"
import { Textarea } from "@envoyos/ui/textarea"
import { Option, Schema } from "effect"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { LayoutView } from "../app/LayoutView.tsx"
import { Surface } from "../components/Surface.tsx"
import { SizePicker } from "../components/WidgetConfigure.tsx"
import type { DesktopBoard } from "../hooks/useBoard.ts"
import { Assistant } from "./Assistant.tsx"
import { Composition, readLayout } from "./Composition.tsx"

const parseSnapshot = Schema.decodeOption(Schema.fromJsonString(Snapshot), { onExcessProperty: "error" })
const emptySnapshot = "{\"values\":{}}"

const starter: Layout = [
  { id: "date", kind: "markdown", text: "**{date}**" },
  { id: "unread", kind: "text", text: "{inbox} unread messages" },
  { id: "plan", kind: "checkbox", text: "Plan the day" }
]
const kinds = [
  "text",
  "markdown",
  "checkbox",
  "toggle",
  "slider",
  "progress",
  "ring",
  "gauge",
  "chart",
  "icon",
  "spacer"
] as const
const modes = ["Blocks", "JSON", "AI draft"] as const
const tokens = ["time", "date", "inbox", "approvals", "runs"]
const format = (layout: Layout) => JSON.stringify(layout, null, 2)

function Blocks({ layout, update }: { layout: Layout; update: (layout: Layout) => void }) {
  function change(index: number, patch: Partial<Layout[number]>) {
    update(layout.map((part, i) => i === index ? { ...part, ...patch } : part))
  }

  function move(index: number, offset: number) {
    const next = [...layout]
    const [part] = next.splice(index, 1)
    next.splice(index + offset, 0, part)
    update(next)
  }

  return (
    <div className="grid gap-3">
      {layout.map((block, i) => {
        const label = "Block " + (i + 1)
        const simple = kinds.some((kind) => kind === block.kind)
        const numeric = ["ring", "progress", "slider", "gauge"].includes(block.kind)

        return (
          <div className="grid gap-2 rounded-xl border border-hairline p-3" key={block.id}>
            <div className="flex items-center gap-1">
              {simple
                ? (
                  <Choice
                    label={label + " type"}
                    className="mr-auto w-32"
                    value={block.kind}
                    options={kinds.map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }))}
                    onValueChange={(kind) =>
                      change(i, { kind, ...kind === "chart" && !block.points ? { points: [2, 4, 3, 8, 6, 9] } : {} })}
                  />
                )
                : <span className="mr-auto">{block.kind}</span>}
              <IconButton aria-label={label + " up"} disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUpIcon size={14} />
              </IconButton>
              <IconButton aria-label={label + " down"} disabled={i === layout.length - 1} onClick={() => move(i, 1)}>
                <ArrowUpIcon className="rotate-180" size={14} />
              </IconButton>
              <IconButton
                aria-label={"Remove block " + (i + 1)}
                disabled={layout.length === 1}
                onClick={() => update(layout.filter((part) => part.id !== block.id))}
              >
                <Trash2Icon size={14} />
              </IconButton>
            </div>
            {block.kind !== "spacer" && (
              <Input
                aria-label={label + " text"}
                maxLength={1024}
                value={block.text ?? ""}
                onChange={(e) => change(i, { text: e.target.value })}
              />
            )}
            {numeric && (
              <NumberInput
                aria-label={label + " percentage"}
                unit="%"
                min={0}
                max={100}
                value={block.value ?? 0}
                onValueChange={(value) => change(i, { value: value ?? 0 })}
              />
            )}
            {block.kind === "chart" && (
              <Input
                aria-label={label + " points"}
                key={block.id}
                defaultValue={block.points?.join(", ") ?? ""}
                onBlur={(e) =>
                  change(i, { points: e.target.value.split(",").map(Number).filter(Number.isFinite).slice(0, 128) })}
              />
            )}
          </div>
        )
      })}
      <Button
        variant="secondary"
        disabled={layout.length >= 48}
        onClick={() => update([...layout, { id: "b" + crypto.randomUUID(), kind: "text", text: "New block" }])}
      >
        <PlusIcon size={14} />Add block
      </Button>
    </div>
  )
}

/** @internal */
export function Builder({ board }: { board: DesktopBoard }) {
  const original = board.tiles.find((t) => t.id === board.builder)
  const [tile, set] = useState(() => original ?? board.defaults("custom"))
  const [title, name] = useState(tile.title ?? "My day")
  const [mode, switchTo] = useState<typeof modes[number]>("Blocks")
  const [source, edit] = useState(() => format(readLayout(tile.settings.layout ?? "") ?? starter))
  const [fields, write] = useState(tile.settings)
  const [mock, setMock] = useState(emptySnapshot)
  const [event, record] = useState("")
  const [feedback, report] = useState("")
  const snapshot = Option.getOrUndefined(parseSnapshot(mock))
  const layout = readLayout(source)
  const [w, h] = tile.size.split("x").map(Number)
  const ratio = Math.min(1, 300 / (w * 150 - 14))
  const back = () => board.build("")

  function copy() {
    // Without a secure context `navigator.clipboard` is missing, which the chain reports as a failed copy.
    void Promise.resolve().then(() => navigator.clipboard.writeText(source)).then(
      () => report("Layout copied"),
      () => report("Copy failed. Select the layout and copy it manually.")
    )
  }

  function save() {
    if (!layout || !title.trim()) return

    const next = { ...tile, title: title.trim(), settings: { ...tile.settings, layout: JSON.stringify(layout) } }
    const done = original ? board.patch(original, next) : board.add(next)
    if (done) back()
  }

  return (
    <div className="@container flex h-full flex-col text-[13px]">
      <div className="flex items-center justify-between gap-2 border-b border-hairline p-3">
        <Button variant="ghost" size="sm" onClick={back}>
          <ChevronLeftIcon size={14} />Gallery
        </Button>
        <h2 className="font-semibold max-@lg:hidden">Widget builder</h2>
        <Button size="sm" disabled={!title.trim() || !layout} onClick={save}>
          {original ? "Save design" : "Add to desktop"}
        </Button>
      </div>
      <div className="grid min-h-0 flex-1 overflow-auto @2xl:grid-cols-[minmax(320px,1fr)_1fr]">
        <div className="grid min-w-0 place-content-center justify-items-center gap-5 bg-gradient-to-br from-sky-300/40 via-indigo-400/25 to-orange-200/50 p-4 @2xl:overflow-auto">
          <div style={{ width: (w * 150 - 14) * ratio, height: (h * 150 - 14) * ratio }}>
            <div
              style={{
                width: w * 150 - 14,
                height: h * 150 - 14,
                transform: "scale(" + ratio + ")",
                transformOrigin: "top left"
              }}
            >
              <Surface tile={tile}>
                {mode === "JSON" && layout && snapshot ?
                  (
                    <LayoutView
                      size={tile.size}
                      layout={layout}
                      values={snapshot.values}
                      onAction={(id, value) => record(JSON.stringify({ id, value }))}
                    />
                  ) :
                  layout
                  ? (
                    <Composition
                      settings={{ ...fields, layout: source }}
                      active
                      items={board.items}
                      size={tile.size}
                      save={write}
                    />
                  )
                  : <p className="text-xs">Waiting for a valid layout</p>}
              </Surface>
            </div>
          </div>
          {!original?.stack && !(original && board.state.locked) && (
            <SizePicker board={board} tile={tile} change={set} />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4 p-4 @2xl:min-h-0">
          <Input aria-label="Widget name" value={title} maxLength={64} onChange={(e) => name(e.target.value)} />
          <div className="flex gap-1">
            {modes.map((value) => (
              <Button
                key={value}
                size="sm"
                variant={mode === value ? "secondary" : "ghost"}
                aria-pressed={mode === value}
                onClick={() => switchTo(value)}
              >
                {value}
              </Button>
            ))}
          </div>
          <div className="min-h-0 space-y-3 pb-2 @2xl:flex-1 @2xl:overflow-y-auto @2xl:pr-1">
            {mode !== "AI draft" && (
              <p className="text-xs leading-relaxed text-fg-muted">
                Live fields <span className="font-mono">{tokens.map((t) => "{" + t + "}").join(" ")}</span>
              </p>
            )}
            {!layout && (
              <p role="alert" className="text-danger">
                Invalid layout. Check the JSON, block IDs, parent order and size.
              </p>
            )}
            {mode === "Blocks" && layout && <Blocks layout={layout} update={(next) => edit(format(next))} />}
            {mode === "JSON" && (
              <>
                <Textarea
                  className="font-mono text-xs"
                  aria-label="Layout JSON"
                  rows={10}
                  value={source}
                  spellCheck={false}
                  onChange={(e) => {
                    edit(e.target.value)
                    report("")
                    record("")
                  }}
                />
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      edit(format([
                        { id: "progress", kind: "ring", text: "Reading", value: 30 },
                        { id: "read", kind: "checkbox", text: "Read today", action: "complete" }
                      ]))
                      setMock("{\"values\":{\"progress\":75}}")
                      record("")
                      report("")
                    }}
                  >
                    Load example
                  </Button>
                  <Button variant="secondary" size="sm" disabled={!layout} onClick={copy}>Copy layout</Button>
                </div>
                {feedback && <p role="status" className="text-xs">{feedback}</p>}
                <div className="space-y-2">
                  <h3 className="font-medium">Test snapshot</h3>
                  <Textarea
                    className="font-mono text-xs"
                    aria-label="Snapshot JSON"
                    rows={3}
                    value={mock}
                    spellCheck={false}
                    onChange={(e) => setMock(e.target.value)}
                  />
                  {!snapshot && (
                    <p role="alert" className="text-danger">
                      Invalid snapshot. Provide a values object keyed by block ID.
                    </p>
                  )}
                  {event && <p role="status" className="break-all font-mono text-xs">{event}</p>}
                </div>
                <p className="text-xs text-fg-muted">
                  Only the layout is saved. This playground simulates worker values and records actions locally. Links
                  and jobs stay offline.
                </p>
              </>
            )}
            {mode === "AI draft" && (
              <Assistant
                preview={board.preview}
                apply={(title, next) => {
                  name(title)
                  edit(format(next))
                  switchTo("Blocks")
                }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
