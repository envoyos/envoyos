import type { profile } from "@envoyos/protocol/ai/Profiles"
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"

import { useScreen } from "../../../hooks/useScreen.ts"
import type { serviceApp } from "../../platform/model/serviceApp.ts"

/** @internal */
export function Choice(
  { label, value, options, change, profiles, apps, disabled = false }: {
    disabled?: boolean
    apps?: ReadonlyArray<ReturnType<typeof serviceApp>>
    profiles?: ReadonlyArray<typeof profile.Type>
    label: string
    value: string
    options: ReadonlyArray<string>
    change: (name: string) => void
  }
) {
  function identity(id: string) {
    if (label === "Application") {
      const app = apps?.find((item) => item.id === id)
      return app?.installation ? app.name : <AppLabel app={id} />
    }
    const item = profiles?.find((profile) => profile.name === id)
    if (!item) return id || "Unassigned"
    return (
      <span className="flex min-w-0 items-center gap-2">
        <span className="shrink-0 [&>*]:size-3.5">
          <ProviderMark provider={item.provider} />
        </span>
        <span className="truncate">{id}</span>
        <span className="hidden min-w-0 truncate text-xs text-fg-muted @min-[850px]:block">{item.model}</span>
      </span>
    )
  }
  return (
    <Select<string>
      disabled={disabled}
      value={value}
      onValueChange={(option) => {
        if (option !== null) change(option)
      }}
    >
      <SelectTrigger aria-label={label} className="h-8 w-full">
        <span className="flex-1 truncate text-left">{identity(value)}</span>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => <SelectItem key={option} value={option}>{identity(option)}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

/** @internal */
export function RoleSetup({ app, profiles }: { app: string; profiles: ReadonlyArray<typeof profile.Type> }) {
  const { href } = useScreen()

  return (
    <div className="flex flex-wrap gap-4 text-xs font-medium text-fg-muted [&_a]:rounded [&_a:hover]:text-fg">
      {!profiles.some((item) => item.enabled) && (
        <>
          <a className="focus-ring" href={href("providers")}>Providers</a>
          <a className="focus-ring" href={href("models")}>Set up a profile</a>
        </>
      )}
      <a className="focus-ring" href={href("budgets") + "&app=" + encodeURIComponent(app)}>View budgets</a>
    </div>
  )
}
