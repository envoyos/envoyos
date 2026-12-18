/**
 * Stable values with human-readable labels for connection forms.
 * @stability unstable
 * @since 0.0.1
 */
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"
import { SkeletonBox } from "@envoyos/ui/skeleton"

/** @internal */
export function Choice({ label, options, value, change, disabled = false, loading = false }: {
  label: string
  options: ReadonlyArray<string | { id: string; name: string }>
  value: string
  change: (value: string) => void
  disabled?: boolean
  loading?: boolean
}) {
  const choices = options.map((option) => typeof option === "string" ? { id: option, name: option } : option)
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
          <span className="min-w-0 flex-1 truncate text-left">
            {loading
              ? <SkeletonBox width="60%" height={12} />
              : choices.find((item) => item.id === value)?.name ?? (choices.length ? "Choose…" : "None available")}
          </span>
        </SelectTrigger>
        <SelectContent>
          {choices.map((item) => (
            <SelectItem key={item.id} value={item.id}>
              <span className="wrap-anywhere">{item.name}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
