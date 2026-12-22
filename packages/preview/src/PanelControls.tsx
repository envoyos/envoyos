/**
 * The panel's building blocks, shared by the kit's sections and every app's own: a titled group, a labelled row, a
 * choice of a few values, a record picker and a button that dispatches an action.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtom } from "@effect/atom-react"
import { Button } from "@envoyos/ui/button"
import { NativeSelect, NativeSelectOption } from "@envoyos/ui/native-select"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { type ReactNode, useId } from "react"

import { dispatchAtom } from "./PanelAtoms.ts"
import type * as Store from "./Store.ts"

/**
 * A titled group of controls, with an optional hint that says what to look for.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Group({ title, hint, children }: {
  readonly title: string
  readonly hint?: string | undefined
  readonly children: ReactNode
}) {
  const id = useId()

  return (
    <section aria-labelledby={id} className="grid gap-2.5 border-b border-hairline py-4 last:border-b-0">
      <div className="grid gap-0.5">
        <h3 id={id} className="text-xs font-medium text-fg-subtle">{title}</h3>
        {hint && <p className="text-xs text-fg-muted">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

/**
 * One labelled control.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Row({ label, children }: { readonly label: ReactNode; readonly children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <span className="text-[13px] text-fg">{label}</span>
      {children}
    </div>
  )
}

/**
 * One value of a `Choice`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ChoiceOption<A extends string> {
  readonly value: A
  readonly label: string
}

/**
 * Pick one of a few values. Up to four show side by side; more become a list.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Choice<A extends string>({ label, value, options, onChange }: {
  readonly label: string
  readonly value: A
  readonly options: ReadonlyArray<ChoiceOption<A>>
  readonly onChange: (value: A) => void
}) {
  if (options.length > 4) {
    return (
      <NativeSelect aria-label={label} size="sm" value={value} onChange={(event) => onChange(event.target.value as A)}>
        {options.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>
        ))}
      </NativeSelect>
    )
  }

  return (
    <SegmentedControl
      aria-label={label}
      size="sm"
      block
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as A)
      }}
    >
      {options.map((option) => (
        <SegmentedControlItem key={option.value} value={option.value}>{option.label}</SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}

/**
 * Pick one record of the world, by id, to act on. `records` is usually a slice of the world; `describe` names each
 * one the way the app's screens do.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecordPicker<R>({ label, records, id, describe, value, onChange }: {
  readonly label: string
  readonly records: ReadonlyArray<R>
  readonly id: (record: R) => string
  readonly describe: (record: R) => string
  readonly value: string | undefined
  readonly onChange: (id: string) => void
}) {
  if (records.length === 0) return <p className="text-xs text-fg-muted">Nothing to pick in this scenario.</p>

  return (
    <NativeSelect
      aria-label={label}
      size="sm"
      value={value ?? id(records[0]!)}
      onChange={(event) => onChange(event.target.value)}
    >
      {records.map((record) => (
        <NativeSelectOption key={id(record)} value={id(record)}>{describe(record)}</NativeSelectOption>
      ))}
    </NativeSelect>
  )
}

/**
 * Dispatch one action, such as `failRun(id)`. A refusal shows below the button with the error the action declared.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Act({ entry, children, tone = "default" }: {
  readonly entry: Store.Entry
  readonly children: ReactNode
  readonly tone?: "default" | "danger"
}) {
  const [result, dispatch] = useAtom(dispatchAtom(JSON.stringify(entry)))
  const refused = Option.getOrUndefined(AsyncResult.error(result))

  return (
    <span className="inline-grid gap-1">
      <Button size="sm" variant={tone === "danger" ? "danger-soft" : "outline"} onClick={() => dispatch(entry)}>
        {children}
      </Button>
      {refused !== undefined && (
        <span role="status" className="text-xs text-danger-fg">
          Refused with{" "}
          {Predicate.hasProperty(refused, "_tag") && Predicate.isString(refused._tag) ? refused._tag : "an error"}.
        </span>
      )}
    </span>
  )
}
