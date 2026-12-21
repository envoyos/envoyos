/**
 * Keep public addresses available when the agent cannot report DNS or rate limits.
 * @stability unstable
 * @since 0.0.1
 */
import { AppIdentities } from "@envoyos/react-host/AppLabel"
import { identity } from "@envoyos/react-host/IdentityMark"
import { origins } from "@envoyos/react/Branding"
import { Button } from "@envoyos/ui/button"
import { GlobeIcon, ServerIcon } from "@envoyos/ui/icons"
import { use } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { type WorkspaceAddress, workspaceAddress } from "../model/domain.ts"
import { DomainAddresses } from "./DomainAddresses.tsx"

/** @internal */
export function ReadOnlySettings(
  { services = false, refresh, failed = false }: { services?: boolean; refresh?: () => void; failed?: boolean }
) {
  const { operator, view } = useScreen()
  const installed = use(AppIdentities)
  const preview = operator.settingsPreview?.domain.host
  const addresses = origins("app")
  const hostname = (url: string) => new URL(url).hostname
  const workspace: ReadonlyArray<WorkspaceAddress> = preview?.setup?.hosts.map(workspaceAddress) ?? [
    { label: "Home", host: hostname(addresses.home) },
    { label: "API", host: hostname(addresses.api) },
    { label: "Console", host: hostname(addresses.console) },
    ...identity ?
      [
        { label: "Sharing", host: hostname(identity.origins.share) },
        { label: "MCP", host: hostname(identity.origins.mcp) }
      ] as const :
      []
  ]
  const apps = preview
    ? preview.managed.map((app) => new URL(app.origin).hostname)
    : [...new Set([...installed.values()].flatMap(({ origin }) => origin ? [new URL(origin).hostname] : []))]

  const domains = view.area === "domains"
  const Icon = domains ? GlobeIcon : ServerIcon

  return (
    <section className="grid min-w-0 content-start gap-5 wrap-anywhere">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-hairline bg-panel/40 p-5">
        <span className="grid size-11 place-items-center rounded-xl bg-accent-solid/10 text-accent">
          <Icon size={22} />
        </span>
        <div className="grid flex-1 basis-48 gap-1">
          <h2 className="font-medium text-ink">
            {domains
              ? preview?.domain ?? identity?.domain ?? workspace[0]?.host
              : services
              ? "Service settings"
              : "Host settings"}
          </h2>
          <p className="text-xs leading-relaxed text-fg-muted" role={failed ? "alert" : "status"}>
            {failed ?
              "Couldn’t load host settings. Check your connection and try again." :
              domains ?
              "Connect the installation agent to change this domain." :
              "Connect the installation agent to edit these settings."}
          </p>
        </div>
        {refresh && <Button variant="secondary" onClick={refresh}>{failed ? "Retry" : "Check agent"}</Button>}
      </div>
      {!services && <DomainAddresses workspace={workspace} apps={domains ? apps : []} />}
    </section>
  )
}
