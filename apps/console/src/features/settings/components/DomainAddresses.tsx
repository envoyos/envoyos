/**
 * Copy the configured hostnames for system services and installed apps.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { IconButton } from "@envoyos/ui/icon-button"
import { CodeXmlIcon, CopyIcon, HouseIcon, LayoutDashboardIcon, PlugIcon, Share2Icon } from "@envoyos/ui/icons"

import type { ReactNode } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import type { WorkspaceAddress } from "../model/domain.ts"

const icons = {
  Home: HouseIcon,
  API: CodeXmlIcon,
  Console: LayoutDashboardIcon,
  Sharing: Share2Icon,
  MCP: PlugIcon
} satisfies Record<WorkspaceAddress["label"], unknown>

function Address({ host, name }: { host: string; name: ReactNode }) {
  const { notify } = useScreen()

  return (
    <div className="flex items-center justify-between gap-2 px-4 py-3">
      <div className="grid min-w-0 gap-1">
        <span className="flex items-center gap-1.5 font-medium">{name}</span>
        <code className="select-all pl-[22px] text-xs text-fg-muted wrap-anywhere">{host}</code>
      </div>
      <IconButton
        className="shrink-0"
        aria-label={"Copy " + host}
        onClick={() =>
          navigator.clipboard.writeText(host).then(
            () => notify("Address copied"),
            () => notify("Select the address and copy it manually.")
          )}
      >
        <CopyIcon size={15} />
      </IconButton>
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid min-w-0 gap-3 only:col-span-full">
      <h3 className="text-sm font-medium text-ink">{title}</h3>
      <div className="divide-y divide-hairline rounded-xl border border-hairline">{children}</div>
    </section>
  )
}

/** @internal */
export function DomainAddresses(
  { workspace, apps }: { workspace: ReadonlyArray<WorkspaceAddress>; apps: ReadonlyArray<string> }
) {
  return (
    <div className="grid items-start gap-5 @min-[820px]:grid-cols-2">
      {workspace.length > 0 && (
        <Group title="Workspace addresses">
          {workspace.map(({ label, host }) => {
            const Icon = icons[label]
            return (
              <Address
                key={host}
                host={host}
                name={
                  <>
                    <Icon size={16} className="text-fg-muted" />
                    {label}
                  </>
                }
              />
            )
          })}
        </Group>
      )}
      {apps.length > 0 && (
        <Group title="App addresses">
          {apps.map((host) => <Address key={host} host={host} name={<AppLabel app={host.split(".")[0]!} />} />)}
        </Group>
      )}
    </div>
  )
}
