/**
 * Host status updates and request limits with the last applied values.
 * @stability unstable
 * @since 0.0.1
 */
import { runtimeKeys, runtimeLabels, type RuntimeSettings } from "@envoyos/protocol/HostProviders"
import { LayoutGridIcon, PlugIcon, RefreshCwIcon, WebhookIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"

type Settings = typeof RuntimeSettings.Type

const fieldsByKey = {
  refreshSeconds: [
    RefreshCwIcon,
    "Host refresh interval",
    "How often the host reports its status."
  ],
  webhooks: [WebhookIcon, "Webhooks", "Incoming requests from connected services."],
  mcp: [PlugIcon, "MCP clients", "Requests from tools connected through MCP."],
  installed: [LayoutGridIcon, "Installed apps", "Requests to apps running on this host."]
} as const

/** @internal */
export function RuntimeFields({ current, fields, change, disabled }: {
  current: Settings
  fields?: Partial<Record<keyof Settings, string>> | undefined
  change?: (key: keyof Settings, value: string) => void
  disabled: boolean
}) {
  return (
    <div className="grid gap-6">
      {["Host updates", "Request limits"].map((group, index) => (
        <div key={group} className="grid gap-3">
          {index === 1 && <h3 className="text-sm font-medium text-ink">Request limits</h3>}
          <div className="divide-y divide-hairline rounded-xl border border-hairline bg-panel/40">
            {runtimeKeys.filter((key) => (key === "refreshSeconds") === (index === 0)).map((key) => {
              const [Icon, name, description] = fieldsByKey[key]
              const refresh = key === "refreshSeconds"

              return (
                <label key={key} className="flex flex-wrap items-center gap-3 px-4 py-4">
                  <span className="flex flex-[1_1_15rem] items-start gap-3">
                    <Icon className="mt-0.5 shrink-0 text-fg-muted" size={17} />
                    <span className="grid gap-1">
                      <span className="font-medium">{name}</span>
                      <span className="text-xs leading-5 text-fg-muted">{description}</span>
                      {fields?.[key] !== undefined && fields[key] !== String(current[key]) && (
                        <span className="text-xs text-accent">Currently {current[key]}</span>
                      )}
                    </span>
                  </span>
                  <span className="flex items-center gap-2 text-xs text-fg-muted">
                    <Input
                      className="w-24 text-right tabular-nums"
                      aria-label={runtimeLabels[key]}
                      type="number"
                      required
                      min={refresh ? 30 : 1}
                      max={refresh ? 300 : 1000000}
                      value={fields?.[key] ?? String(current[key])}
                      disabled={disabled}
                      onChange={(event) => change?.(key, event.target.value)}
                    />
                    <span className="w-14">{refresh ? "seconds" : "per min"}</span>
                  </span>
                </label>
              )
            })}
            {index === 1 && (
              <p className="px-4 py-3 text-xs text-fg-muted">
                Changing a limit restarts the server after you approve it.
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
