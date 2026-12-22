/**
 * Model catalog and named connections for profile setup.
 * @stability unstable
 * @since 0.0.1
 */
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { Select, SelectContent, SelectEmpty, SelectItem, SelectSearch, SelectTrigger } from "@envoyos/ui/select"
import { SkeletonBox } from "@envoyos/ui/skeleton"

import { providerLabel } from "../../../lib/providers.ts"

type Option = { id: string; provider: string; name: string; enabled: boolean }

/**
 * Keep provider identities visible when a workspace has multiple API keys.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ProviderPicker(
  { label, options, value, change, loading = false }: {
    loading?: boolean
    label: string
    options: ReadonlyArray<Option>
    value: string
    change: (value: string) => void
  }
) {
  const selected = options.find((item) => item.id === value)
  function identity(item: Option) {
    return (
      <span className="flex min-w-0 flex-1 items-center gap-2 text-left">
        <span className="shrink-0 [&>*]:size-4">
          <ProviderMark provider={item.provider} />
        </span>
        <span className="truncate">{item.name}</span>
        {item.id !== item.provider && (
          <span className="truncate text-xs text-fg-muted">{providerLabel("model", item.provider)}</span>
        )}
        {!item.enabled && <span className="text-xs text-fg-muted">Disabled</span>}
      </span>
    )
  }

  return (
    <div className="grid min-w-0 gap-1.5">
      {label}
      <Select<string>
        value={value}
        disabled={loading}
        onValueChange={(id) => {
          if (id) change(id)
        }}
      >
        <SelectTrigger className="h-8 w-full" aria-label={label} aria-busy={loading}>
          {loading
            ? <SkeletonBox width="55%" height={12} />
            : selected
            ? identity(selected)
            : <span className="text-fg-subtle">Select a connection</span>}
        </SelectTrigger>
        <SelectContent>
          {options.map((item) => (
            <SelectItem key={item.id} value={item.id} disabled={!item.enabled}>{identity(item)}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/**
 * Limit standard providers to known IDs and keep large inventories searchable.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ModelPicker(
  { options, value, change, placeholder, loading = false }: {
    loading?: boolean
    options: ReadonlyArray<string>
    value: string
    change: (value: string) => void
    placeholder: string
  }
) {
  return (
    <div className="grid min-w-0 gap-1.5">
      Model ID
      <Select<string>
        value={value}
        disabled={loading || !options.length}
        onValueChange={(id) => {
          if (id) change(id)
        }}
      >
        <SelectTrigger className="h-8 w-full" aria-label="Model ID" aria-busy={loading}>
          {loading
            ? <SkeletonBox width="45%" height={12} />
            : <span className="truncate" title={value}>{value || placeholder}</span>}
        </SelectTrigger>
        <SelectContent>
          <SelectSearch placeholder="Search models" />
          <SelectEmpty>No matching models</SelectEmpty>
          {options.map((id) => (
            <SelectItem key={id} value={id}>
              <span className="truncate" title={id}>{id}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
