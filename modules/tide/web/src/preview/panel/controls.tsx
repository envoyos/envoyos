// The panel's building blocks, shared by every section: the store as React reads it, a titled group, a labelled row,
// a choice of a few options, a switch with its words, and an action button.
import { Button } from "@envoyos/tide-ui/button"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/tide-ui/segmented-control"
import { Switch } from "@envoyos/tide-ui/switch"
import { type ReactNode, useCallback, useId, useSyncExternalStore } from "react"
import { type PreviewStore, previewStore } from "../store.ts"

/** The store, re-rendering the component whenever the world or a setting changes. */
export const usePreview = (): PreviewStore => {
  const store = previewStore()
  useSyncExternalStore(store.subscribe, store.version)
  return store
}

/** A titled group of controls. */
export function Group({ title, hint, children }: Readonly<{ title: string; hint?: string; children: ReactNode }>) {
  return (
    <section className="grid gap-2.5 border-b border-border px-4 py-4 last:border-b-0">
      <div className="grid gap-0.5">
        <h3 className="text-[12px] font-semibold tracking-[0.04em] text-fg-subtle uppercase">{title}</h3>
        {hint === undefined ? null : <p className="text-[12.5px] leading-snug text-fg-muted">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

/** One labelled control. */
export function Row({ label, children }: Readonly<{ label: ReactNode; children: ReactNode }>) {
  return (
    <div className="grid gap-1.5">
      <span className="text-[13px] font-medium text-fg">{label}</span>
      {children}
    </div>
  )
}

/** A choice of a few options, one pressed. */
export function Choice<A extends string>(
  { label, onChange, options, value }: Readonly<{
    label: string
    value: A
    options: ReadonlyArray<{ readonly value: A; readonly label: string }>
    onChange: (value: A) => void
  }>
) {
  const change = useCallback((next: string | null) => {
    if (next !== null) onChange(next as A)
  }, [onChange])

  return (
    <SegmentedControl size="sm" block aria-label={label} value={value} onValueChange={change}>
      {options.map((option) => (
        <SegmentedControlItem key={option.value} value={option.value} className="px-2 text-[12px]">
          {option.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}

/** A switch with the words that say what it turns on. */
export function Toggle(
  { checked, children, onChange }: Readonly<{ checked: boolean; children: ReactNode; onChange: (on: boolean) => void }>
) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-3 text-[13px] font-medium">
      <span id={id}>{children}</span>
      <Switch checked={checked} onCheckedChange={onChange} aria-labelledby={id} />
    </div>
  )
}

/** A small button that runs `run` with `value`, so a list of them shares one handler. */
export function Act<A>(
  { children, disabled = false, run, tone = "secondary", value }: Readonly<{
    children: ReactNode
    value: A
    run: (value: A) => void
    disabled?: boolean
    tone?: "secondary" | "danger-soft"
  }>
) {
  const click = useCallback(() => run(value), [run, value])
  return <Button size="sm" variant={tone} disabled={disabled} onClick={click}>{children}</Button>
}
