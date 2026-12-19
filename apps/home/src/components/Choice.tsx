/**
 * A single selection from a named list of Home options.
 * @stability unstable
 * @since 0.0.1
 */
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"

interface Props<Value extends string> {
  label: string
  value: Value
  options: ReadonlyArray<{ value: Value; label: string }>
  onValueChange: (value: Value) => void
  className?: string
}

/** @internal */
export function Choice<Value extends string>({ label, value, options, onValueChange, className }: Props<Value>) {
  return (
    <Select<Value>
      presentation="auto"
      value={value}
      onValueChange={(next) => {
        if (next !== null) onValueChange(next)
      }}
    >
      <SelectTrigger aria-label={label} className={className ?? ""} />
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} label={option.label}>{option.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
