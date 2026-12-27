/**
 * Stable values with human-readable labels for Console forms.
 * @stability unstable
 * @since 0.0.1
 */
import { Field, FieldError } from "@envoyos/ui/field"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import type { ReactNode } from "react"

/**
 * A select of stable values. `render` draws an option's id in the trigger and the list, in place of its name and icon.
 * An empty string is a real option when `options` lists it; otherwise an empty value shows the placeholder. `error`
 * shows under the select and marks it invalid.
 * @internal
 */
export function Choice(
  { label, labelHidden = false, options, value, change, render, disabled = false, loading = false, error }: {
    label: string
    /** The trigger keeps `label` as its accessible name, for a choice whose caller shows its own heading. */
    labelHidden?: boolean
    options: ReadonlyArray<string | { id: string; name: string; icon?: ReactNode }>
    value: string
    change: (value: string) => void
    render?: (id: string) => ReactNode
    disabled?: boolean
    loading?: boolean
    error?: string | undefined
  }
) {
  const choices = options.map((option) => typeof option === "string" ? { id: option, name: option } : option)
  const selected = choices.find((item) => item.id === value)
  const draw = (item: { id: string; name: string; icon?: ReactNode }) =>
    render ? render(item.id) : (
      <>
        {item.icon}
        <span className="wrap-anywhere">{item.name}</span>
      </>
    )
  const select = (
    <Select<string>
      disabled={loading || disabled || choices.length === 0}
      value={selected ? value : null}
      onValueChange={(option) => {
        if (option !== null) change(option)
      }}
    >
      <SelectTrigger className="h-8 w-full" aria-label={label} aria-busy={loading}>
        {!render && selected?.icon}
        <span className="min-w-0 flex-1 truncate text-left">
          {loading
            ? <SkeletonBox width="60%" height={12} />
            : selected
            ? render ? render(selected.id) : selected.name
            : choices.length
            ? "Choose…"
            : "None available"}
        </span>
      </SelectTrigger>
      <SelectContent>
        {choices.map((item) => (
          <SelectItem key={item.id} value={item.id}>
            <span className="flex min-w-0 items-center gap-2">{draw(item)}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )

  if (labelHidden) return select

  return (
    <Field className="grid min-w-0 gap-1.5" invalid={!!error}>
      <span className="text-[13px] leading-5 font-medium text-fg-muted">{label}</span>
      {select}
      {error && <FieldError role="alert">{error}</FieldError>}
    </Field>
  )
}
