import { installation } from "@envoyos/react/Branding"
import { Button } from "@envoyos/ui/button"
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
  const { operator, notify } = useScreen()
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

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-3 px-3 pt-4 @min-[720px]:px-[22px]">
        <div className="mr-auto grid min-w-0 gap-1">
          <h2 className="font-medium">Connect with OAuth</h2>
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
          Copy server URL
        </Button>
      </div>
      <div className="min-h-0 flex-1">
        <ResourceList />
      </div>
    </div>
  )
}
