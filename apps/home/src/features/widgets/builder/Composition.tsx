/**
 * Resolve display tokens locally. A personal layout can only write its own field values.
 * @stability unstable
 * @since 0.0.1
 */
import { Layout } from "@envoyos/sdk/Widgets"
import { Option, Schema } from "effect"
import { useMemo } from "react"

import { LayoutView } from "../app/LayoutView.tsx"
import type { NativeProps } from "../native/types.ts"
import { useClock } from "../native/types.ts"

const decode = Schema.decodeOption(Schema.fromJsonString(Layout), { onExcessProperty: "error" })

/** @internal */
export function readLayout(source: string) {
  return Option.getOrUndefined(decode(source))
}

type Props = Pick<NativeProps, "size" | "settings" | "save" | "active" | "items">

/** @internal */
export function Composition({ size, settings, save, active, items }: Props) {
  const source = settings.layout ?? ""
  const blocks = useMemo(() => readLayout(source), [source])
  const now = useClock(active && /\{(time|date)\}/.test(source), 10000)
  const counters = items.find((w) => w.id === "activity")
  const tokens = new Map([
    ["time", now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })],
    ["date", now.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })],
    ...counters?.source === "system" ? counters.counters?.map((c) => [c.id, c.value] as const) ?? [] : []
  ])

  if (!blocks) return <p role="alert">Open the builder to fix this layout.</p>

  const values: Record<string, string | boolean | number> = Object.create(null)
  const layout = blocks.map((block) => {
    const state = settings["field." + block.id]
    if (state !== undefined) {
      if (block.kind === "checkbox" || block.kind === "toggle" || block.kind === "playback") {
        values[block.id] = state === "true"
      }
      if (block.kind === "slider" && Number.isFinite(Number(state))) values[block.id] = Number(state)
      if (block.kind === "input") tokens.set(block.id, state)
    }

    const { action: _action, ...display } = block
    return {
      ...display,
      ...(["button", "playback"].includes(block.kind) ? {} : { action: block.id }),
      text: (block.text ?? "").replace(/\{([a-z][a-z0-9_-]*)\}/g, (_, id: string) => tokens.get(id) ?? "—")
    }
  })

  return (
    <LayoutView
      size={size}
      layout={layout}
      values={values}
      active={active}
      onAction={(id, value) => save({ ...settings, ["field." + id]: String(value) })}
    />
  )
}
