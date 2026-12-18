/**
 * Keep active connections and revocation in reach as the app catalog grows.
 * @stability unstable
 * @since 0.0.1
 */
import { installation } from "@envoyos/react/Branding"
import { Button } from "@envoyos/ui/button"
import { CopyIcon, PlugIcon } from "@envoyos/ui/icons"
import { useRouterState } from "@tanstack/react-router"
import { useState } from "react"

import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { McpClientSetup } from "../components/McpClientSetup.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function McpScreen() {
  const { operator, notify, rows } = useScreen()
  const [section, setSection] = useState("Connections")
  const [preview, setPreview] = useState(false)
  const consent = useRouterState({ select: (state) => new URLSearchParams(state.location.searchStr).get("authorize") })
  const request = operator.preview ? preview ? "preview" : null : consent
  const url = operator.preview
    ? "https://mcp.example.invalid/mcp"
    : (installation?.origins.mcp ?? location.origin.replace("://console.", "://mcp.")) + "/mcp"

  if (request) {
    if (!operator.preview && !/^[\w-]{43}$/.test(request)) {
      return <p role="alert" className="p-5">Start a new connection from your MCP client.</p>
    }
    return <McpClientSetup key={request} request={request} close={() => setPreview(false)} />
  }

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
        {operator.preview && (
          <Button size="sm" variant="secondary" onClick={() => setPreview(true)}>Preview consent</Button>
        )}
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
