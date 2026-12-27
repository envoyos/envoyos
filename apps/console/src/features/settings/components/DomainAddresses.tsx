/**
 * Copy the web addresses of the workspace and its installed apps.
 * @stability unstable
 * @since 0.0.1
 */
import { AppMark, appName } from "@envoyos/react-host/AppLabel"
import { CopyButton } from "@envoyos/ui/copy-button"
import { CodeXmlIcon, HouseIcon, LayoutDashboardIcon, PlugIcon, Share2Icon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import type { ReactNode } from "react"

import type { WorkspaceAddress } from "../model/domain.ts"

const services = {
  Home: [HouseIcon, "Home"],
  Console: [LayoutDashboardIcon, "Console"],
  Sharing: [Share2Icon, "Shared links"],
  MCP: [PlugIcon, "AI tools"],
  API: [CodeXmlIcon, "API"]
} as const satisfies Record<WorkspaceAddress["label"], unknown>

function Address({ icon, name, host }: { icon: ReactNode; name: string; host: string }) {
  return (
    <SettingsRow icon={icon} title={name} className="flex-nowrap [&>div:first-child]:basis-24">
      <code className="min-w-0 text-right font-sans text-fg-muted select-all wrap-anywhere">{host}</code>
      <CopyButton iconOnly size="sm" variant="ghost" className="shrink-0" value={host} label={"Copy " + host} />
    </SettingsRow>
  )
}

/**
 * Lists the workspace and app hostnames with a copy button each.
 * @internal
 */
export function DomainAddresses(
  { workspace, apps }: { workspace: ReadonlyArray<WorkspaceAddress>; apps: ReadonlyArray<string> }
) {
  return (
    <>
      {workspace.length > 0 && (
        <SettingsList title="Workspace addresses">
          {workspace.map(({ label, host }) => {
            const [Icon, name] = services[label]

            return <Address key={host} host={host} name={name} icon={<Icon size={16} />} />
          })}
        </SettingsList>
      )}
      {apps.length > 0 && (
        <SettingsList title="App addresses">
          {apps.map((host) => {
            const app = host.split(".")[0] ?? host

            return <Address key={host} host={host} name={appName(app)} icon={<AppMark app={app} />} />
          })}
        </SettingsList>
      )}
    </>
  )
}
