/**
 * Pickers for a provider and for one of its models.
 * @stability unstable
 * @since 0.0.1
 */
import type { CatalogEntry } from "@envoyos/protocol/ai/Catalog"
import { FieldLabel } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { Select, SelectContent, SelectEmpty, SelectItem, SelectSearch, SelectTrigger } from "@envoyos/ui/select"
import { SkeletonBox } from "@envoyos/ui/skeleton"

import { providerLabel } from "../../../lib/providers.ts"
import { priceLabel } from "../model/modelPrice.ts"

type Option = { id: string; provider: string; name: string; enabled: boolean }

function Identity({ item }: { item: Option }) {
  const label = providerLabel("model", item.provider)

  return (
    <span className="flex min-w-0 flex-1 items-center gap-2 text-left">
      <span className="grid size-4 shrink-0 place-items-center [&>*]:size-4">
        <ProviderMark provider={item.provider} />
      </span>
      <span className="truncate">{item.name}</span>
      {!item.name.startsWith(label) && <span className="truncate text-xs text-fg-muted">{label}</span>}
      {!item.enabled && <span className="text-xs text-fg-muted">Off</span>}
    </span>
  )
}

/**
 * Pick one of the owner's providers. Each shows its logo, and its provider when the owner named the key.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ProviderPicker(
  { options, value, change, loading = false }: {
    loading?: boolean
    options: ReadonlyArray<Option>
    value: string
    change: (value: string) => void
  }
) {
  const selected = options.find((item) => item.id === value)

  return (
    <div className="grid min-w-0 gap-1.5">
      <FieldLabel>Provider</FieldLabel>
      <Select<string>
        value={value || null}
        disabled={loading}
        onValueChange={(id) => {
          if (id) change(id)
        }}
      >
        <SelectTrigger className="w-full" aria-label="Provider" aria-busy={loading}>
          {loading
            ? <SkeletonBox width="55%" height={12} />
            : selected
            ? <Identity item={selected} />
            : <span className="text-fg-subtle">Choose a provider</span>}
        </SelectTrigger>
        <SelectContent>
          {options.map((item) => (
            <SelectItem key={item.id} value={item.id} disabled={!item.enabled}>
              <Identity item={item} />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/**
 * Pick a model by its ID, with its price beside it. The list is searchable, because some providers offer hundreds.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ModelPicker(
  { options, entries, provider, value, change, placeholder, loading = false }: {
    loading?: boolean
    options: ReadonlyArray<string>
    /** The catalog, for the prices. */
    entries: ReadonlyArray<typeof CatalogEntry.Type>
    provider: string | undefined
    value: string
    change: (value: string) => void
    placeholder: string
  }
) {
  const format = useFormat()
  const prices = new Map(
    entries.filter((item) => item.provider === provider).map((item) => [item.model, priceLabel(provider, item, format)])
  )

  return (
    <div className="grid min-w-0 gap-1.5">
      <FieldLabel>Model</FieldLabel>
      <Select<string>
        value={value || null}
        disabled={loading || !options.length}
        onValueChange={(id) => {
          if (id) change(id)
        }}
      >
        <SelectTrigger className="w-full" aria-label="Model" aria-busy={loading}>
          {loading
            ? <SkeletonBox width="45%" height={12} />
            : (
              <span className={"min-w-0 flex-1 truncate text-left" + (value ? "" : " text-fg-subtle")} title={value}>
                {value || placeholder}
              </span>
            )}
        </SelectTrigger>
        <SelectContent>
          <SelectSearch placeholder="Search models" />
          <SelectEmpty>No matching models</SelectEmpty>
          {options.map((id) => (
            <SelectItem key={id} value={id}>
              <span className="flex min-w-0 items-center gap-4">
                <span className="min-w-0 flex-1 truncate" title={id}>{id}</span>
                <span className="shrink-0 text-xs text-fg-muted tabular-nums">{prices.get(id)}</span>
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
