/**
 * Stable values with human-readable labels for Console forms.
 * @stability unstable
 * @since 0.0.1
 */
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import type { ReactNode } from "react"

/** @internal */
export function Choice({ label, options, value, change, disabled = false, loading = false }: {
  label: string
  options: ReadonlyArray<string | { id: string; name: string; icon?: ReactNode }>
  value: string
  change: (value: string) => void
  disabled?: boolean
  loading?: boolean
}) {
  const choices = options.map((option) => typeof option === "string" ? { id: option, name: option } : option)
  const selected = choices.find((item) => item.id === value)
  return (
    <div className="grid min-w-0 gap-1.5">
      <span>{label}</span>
      <Select<string>
        disabled={loading || disabled || choices.length === 0}
        value={value || null}
        onValueChange={(option) => {
          if (option) change(option)
        }}
      >
        <SelectTrigger className="h-8 w-full" aria-label={label} aria-busy={loading}>
          {selected?.icon}
          <span className="min-w-0 flex-1 truncate text-left">
            {loading
              ? <SkeletonBox width="60%" height={12} />
              : selected?.name ?? (choices.length ? "Choose…" : "None available")}
          </span>
        </SelectTrigger>
        <SelectContent>
          {choices.map((item) => (
            <SelectItem key={item.id} value={item.id}>
              <span className="flex min-w-0 items-center gap-2">
                {item.icon}
                <span className="wrap-anywhere">{item.name}</span>
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
