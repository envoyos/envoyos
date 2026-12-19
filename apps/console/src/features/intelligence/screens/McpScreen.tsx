/**
 * Keep active connections and revocation in reach as the app catalog grows.
 * @stability unstable
 * @since 0.0.1
 */
import { AppIdentities } from "@envoyos/react-host/AppLabel"
import { installation } from "@envoyos/react/Branding"
import { Button } from "@envoyos/ui/button"
import { CopyIcon, PlugIcon } from "@envoyos/ui/icons"
import { useRouteContext, useRouter, useRouterState } from "@tanstack/react-router"
import { useState } from "react"

import { ResourceList } from "../../../components/ResourceList.tsx"
import { useInstalledApps } from "../../../hooks/useInstalledApps.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { McpClientSetup } from "../components/McpClientSetup.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function McpScreen() {
  const { operator } = useRouteContext({ from: "__root__" })
  const router = useRouter()
  const search = useRouterState({ select: (state) => state.location.searchStr })
  const params = new URLSearchParams(search)
  const request = params.get("authorize")
  if (request === null) {
    return (
      <McpDashboard
        open={() => {
          params.set("authorize", "preview")
          router.history.push("/mcp?" + params)
        }}
      />
    )
  }

  return (
    <Review
      key={request}
      request={request}
      valid={operator.preview ? request === "preview" : /^[\w-]{43}$/.test(request)}
      close={() => {
        params.delete("authorize")
        router.history.replace("/mcp?" + params)
      }}
    />
  )
}

function Review({ request, valid, close }: { request: string; valid: boolean; close: () => void }) {
  const { operator } = useRouteContext({ from: "__root__" })
  const { identities } = useInstalledApps(operator)

  return (
    <main className="@container flex h-dvh flex-col overflow-auto bg-sidebar px-2 py-4 text-[13px] font-[450] text-fg tracking-[-.01em] sm:px-5 sm:py-10 [&_:is(button,summary)]:cursor-pointer [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-focus">
      <title>Review MCP access</title>
      <div className="m-auto w-full max-w-3xl rounded-2xl border border-hairline bg-bg shadow-sm">
        <AppIdentities value={identities}>
          {valid
            ? <McpClientSetup request={request} close={close} />
            : <p role="alert" className="p-5">Start a new connection from your MCP client.</p>}
        </AppIdentities>
      </div>
    </main>
  )
}

function McpDashboard({ open }: { open: () => void }) {
  const { operator, notify, rows } = useScreen()
  const [section, setSection] = useState("Connections")
  const url = operator.preview
    ? "https://mcp.example.invalid/mcp"
    : (installation?.origins.mcp ?? location.origin.replace("://console.", "://mcp.")) + "/mcp"

  const groups = [
    { label: "Connections", rows: rows.filter((row) => row.section === "Clients" || row.section === "Sessions") },
    {
      label: "App catalog",
      rows: rows.filter((row) => ["Tools", "Resources", "Skills", "Prompts"].includes(String(row.section)))
    },
    { label: "Activity", rows: rows.filter((row) => row.section === "Invocations") }
  ].filter((group) => group.label === "Connections" || group.rows.length)
  const current = groups.find((group) => group.label === section) ?? groups[0]

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-3 px-3 pt-4 @min-[720px]:px-[22px]">
        <div className="mr-auto grid min-w-0 gap-1">
          <h2 className="flex items-center gap-2 font-medium">
            <PlugIcon size={16} className="text-icon" />Connect with OAuth
          </h2>
          <code className="wrap-anywhere text-xs text-fg-muted">{url}</code>
        </div>
        {operator.preview && <Button size="sm" variant="secondary" onClick={open}>Preview consent</Button>}
        <Button
          size="sm"
          onClick={() =>
            navigator.clipboard.writeText(url).then(
              () => notify("Server URL copied"),
              () => notify("Select the server URL and copy it manually.")
            )}
        >
          <CopyIcon />Copy server URL
        </Button>
      </div>
      {groups.length > 1 && (
        <div role="group" aria-label="MCP records" className="flex flex-wrap gap-1 px-3 pt-4 @min-[720px]:px-[22px]">
          {groups.map(({ label }) => (
            <Button
              key={label}
              size="sm"
              aria-pressed={label === current.label}
              variant={label === current.label ? "secondary" : "ghost"}
              onClick={() => setSection(label)}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
      <div className="min-h-0 flex-1">
        <ResourceList key={current.label} rows={current.rows} />
      </div>
    </div>
  )
}
