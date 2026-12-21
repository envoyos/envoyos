/**
 * Host status updates and request limits with the last applied values.
 * @stability unstable
 * @since 0.0.1
 */
import { runtimeKeys, runtimeLabels, type RuntimeSettings } from "@envoyos/protocol/HostProviders"
import { LayoutGridIcon, PlugIcon, RefreshCwIcon, WebhookIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import type { ReactNode } from "react"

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

/**
 * The host settings rows. `input` renders each row's control and its error; without it, each row shows the current
 * value in a disabled input, as the pending state does.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RuntimeFields({ current, input }: {
  current: Settings
  input?: ((key: keyof Settings, label: string) => ReactNode) | undefined
}) {
  return (
    <div className="grid gap-6">
      {["Host updates", "Request limits"].map((group, index) => (
        <div key={group} className="grid gap-3">
          {index === 1 && <h3 className="text-sm font-medium text-ink">Request limits</h3>}
          <div className="divide-y divide-hairline rounded-xl border border-hairline bg-panel/40">
            {runtimeKeys.filter((key) => (key === "refreshSeconds") === (index === 0)).map((key) => {
              const [Icon, name, description] = fieldsByKey[key]

              return (
                <div key={key} className="flex flex-wrap items-start gap-3 px-4 py-4">
                  <span className="flex flex-[1_1_15rem] items-start gap-3">
                    <Icon className="mt-0.5 shrink-0 text-fg-muted" size={17} />
                    <span className="grid gap-1">
                      <span className="font-medium">{name}</span>
                      <span className="text-xs leading-5 text-fg-muted">{description}</span>
                    </span>
                  </span>
                  {input?.(key, runtimeLabels[key]) ?? (
                    <Input
                      className="w-24 text-right tabular-nums"
                      aria-label={runtimeLabels[key]}
                      value={String(current[key])}
                      disabled
                      readOnly
                    />
                  )}
                </div>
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

/**
 * The unit shown after a runtime setting's input.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function runtimeUnit(key: keyof Settings) {
  return key === "refreshSeconds" ? "seconds" : "per min"
}
