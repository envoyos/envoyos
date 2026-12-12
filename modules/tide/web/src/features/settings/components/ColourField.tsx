import { accountColours } from "@envoyos/tide-domain/accounts/Account"
import { cn } from "@envoyos/tide-ui/lib/cn"
import { CheckIcon } from "lucide-react"
import { type ChangeEvent, useCallback, useMemo, useState } from "react"

function Swatch({ colour, name, checked, group, onPick }: {
  readonly colour: string
  readonly name: string
  readonly checked: boolean
  readonly group: string
  readonly onPick: (colour: string) => void
}) {
  const style = useMemo(() => ({ background: colour }), [colour])
  const change = useCallback((event: ChangeEvent<HTMLInputElement>) => onPick(event.target.value), [onPick])
  return (
    <label className="relative grid size-9 cursor-pointer place-items-center rounded-full" title={name}>
      <input
        type="radio"
        name={group}
        value={colour}
        checked={checked}
        onChange={change}
        aria-label={name}
        className="peer absolute inset-0 cursor-pointer appearance-none rounded-full outline-none"
      />
      <span
        style={style}
        className={cn(
          "pointer-events-none grid size-7 place-items-center rounded-full text-white",
          "peer-focus-visible:shadow-focus",
          checked ? "ring-2 ring-fg ring-offset-2 ring-offset-popover" : "peer-hover:opacity-85"
        )}
      >
        {checked ? <CheckIcon aria-hidden="true" className="size-4" strokeWidth={3} /> : null}
      </span>
    </label>
  )
}

/** An account's colour, picked from tide's swatches. */
export function ColourField({ value, onChange, name }: {
  readonly value: string
  readonly onChange: (colour: string) => void
  /** The radio group's name, unique on the page. */
  readonly name: string
}) {
  // Keep a previously assigned color available even after choosing a preset.
  const [custom] = useState(() => accountColours.some((colour) => colour.value === value) ? null : value)
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="mb-1.5 text-sm leading-5 font-medium text-fg-muted">Color</legend>
      <div className="flex flex-wrap gap-0.5">
        {custom && (
          <Swatch colour={custom} name="Original color" checked={custom === value} group={name} onPick={onChange} />
        )}
        {accountColours.map((colour) => (
          <Swatch
            key={colour.value}
            colour={colour.value}
            name={colour.name}
            checked={colour.value === value}
            group={name}
            onPick={onChange}
          />
        ))}
      </div>
    </fieldset>
  )
}
