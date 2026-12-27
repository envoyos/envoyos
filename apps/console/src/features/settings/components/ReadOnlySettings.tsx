/**
 * Keep public addresses available when the agent cannot report DNS or rate limits.
 * @stability unstable
 * @since 0.0.1
 */
import { AppIdentities } from "@envoyos/react-host/AppLabel"
import { identity } from "@envoyos/react-host/IdentityMark"
import { origins } from "@envoyos/react/Branding"
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { use } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import type { WorkspaceAddress } from "../model/domain.ts"
import { DomainAddresses } from "./DomainAddresses.tsx"

/**
 * The public addresses Console can show while the host agent can't report its settings.
 * @internal
 */
export function ReadOnlySettings(
  { refresh, failed }: { refresh: () => void; failed: boolean }
) {
  const { view } = useScreen()

  const installed = use(AppIdentities)
  const addresses = origins("app")
  const hostname = (url: string) => new URL(url).hostname
  const workspace: ReadonlyArray<WorkspaceAddress> = [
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
  const apps = [
    ...new Set([...installed.values()].flatMap(({ origin }) => origin ? [new URL(origin).hostname] : []))
  ]

  const domains = view.area === "domains"

  return (
    <section className="grid min-w-0 content-start gap-6 wrap-anywhere">
      <Alert
        announce={failed}
        tone={failed ? "danger" : "neutral"}
        action={<Button size="sm" variant="secondary" onClick={refresh}>{failed ? "Retry" : "Check again"}</Button>}
      >
        {failed
          ? "Couldn’t load the server settings. Check your connection and try again."
          : (
            <>
              Run <code className="font-mono text-fg">envoyos service</code> on your server to change{" "}
              {domains ? "the domain" : "these settings"} here.
            </>
          )}
      </Alert>
      {domains && <DomainAddresses workspace={workspace} apps={apps} />}
    </section>
  )
}
