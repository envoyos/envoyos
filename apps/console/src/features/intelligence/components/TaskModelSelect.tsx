/**
 * Pick one of the owner's models for a task.
 * @stability unstable
 * @since 0.0.1
 */
import type { Profile } from "@envoyos/protocol/ai/Profiles"
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger } from "@envoyos/ui/select"

import { modelTitle } from "../model/defaultModels.ts"
import { ProviderName } from "./ProviderName.tsx"

const none = "none"

function ModelName({ model }: { model: typeof Profile.Type }) {
  return (
    <ProviderName provider={model.provider}>
      <span className="shrink-0">{modelTitle(model.name)}</span>
      {modelTitle(model.name) !== model.model && (
        <span className="truncate text-xs text-fg-muted" title={model.model}>{model.model}</span>
      )}
    </ProviderName>
  )
}

/**
 * A menu of `models` with their logos and what they are called. `empty` is the choice without a model.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TaskModelSelect({ label, empty, models, value, change, pending = false, className = "w-full" }: {
  label: string
  empty: string
  models: ReadonlyArray<typeof Profile.Type>
  value: typeof Profile.Type | undefined
  change: (model: typeof Profile.Type | undefined) => void
  pending?: boolean
  className?: string
}) {
  return (
    <Select<string>
      value={value?.name ?? none}
      disabled={pending || !models.length && !value}
      onValueChange={(name) => {
        if (name && name !== (value?.name ?? none)) change(models.find((model) => model.name === name))
      }}
    >
      <SelectTrigger className={"max-w-full min-w-0 " + className} aria-label={label} aria-busy={pending}>
        <span className="flex min-w-0 flex-1 text-left">
          {value ? <ModelName model={value} /> : <span className="text-fg-muted">{empty}</span>}
        </span>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={none}>{empty}</SelectItem>
        {models.length > 0 && <SelectSeparator />}
        {models.map((model) => (
          <SelectItem key={model.name} value={model.name}>
            <ModelName model={model} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
