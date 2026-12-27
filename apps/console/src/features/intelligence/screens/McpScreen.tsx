/**
 * Keep active connections and revocation in reach as the app catalog grows.
 * @stability unstable
 * @since 0.0.1
 */
import type { McpGrant } from "@envoyos/api/Mcp"
import type { Client } from "@envoyos/protocol/Mcp"
import { AppIdentities } from "@envoyos/react-host/AppLabel"
import { installation } from "@envoyos/react/Branding"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { CopyButton } from "@envoyos/ui/copy-button"
import { PlugIcon } from "@envoyos/ui/icons"
import { useRouterState } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Collection } from "../../../components/Collection.tsx"
import { CollectionSkeleton } from "../../../components/CollectionSkeleton.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useInstalledApps } from "../../../hooks/useInstalledApps.ts"
import { mcpCatalogueAtom, mcpClientsAtom, mcpGrantsAtom, mcpHistoryAtom, mcpSessionsAtom } from "../atoms/mcp.ts"
import { ClientActions, SessionActions } from "../components/McpActions.tsx"
import { McpClientSetup } from "../components/McpClientSetup.tsx"
import { mcpList } from "../model/listings.ts"

/**
 * The MCP dashboard, or the consent screen when the URL carries an authorization request.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function McpScreen() {
  const search = useRouterState({ select: (state) => state.location.searchStr })

  const request = new URLSearchParams(search).get("authorize")
  if (request === null) return <McpDashboard />

  return <Review key={request} request={request} valid={/^[\w-]{43}$/.test(request)} />
}

function Review({ request, valid }: { request: string; valid: boolean }) {
  const { identities } = useInstalledApps()

  return (
    <main className="@container flex h-dvh flex-col overflow-auto bg-sidebar px-2 py-4 text-[13px] font-[450] text-fg tracking-[-.01em] sm:px-5 sm:py-10 [&_:is(button,summary)]:cursor-pointer">
      <title>Review MCP access</title>
      <div className="m-auto w-full max-w-3xl rounded-2xl border border-hairline bg-bg shadow-sm">
        <AppIdentities value={identities}>
          {valid
            ? <McpClientSetup request={request} />
            : <p role="alert" className="p-5">Start a new connection from your MCP client.</p>}
        </AppIdentities>
      </div>
    </main>
  )
}

function clientRow(item: typeof Client.Type, grants: ReadonlyArray<typeof McpGrant.Type>) {
  return {
    ...item,
    lastUse: item.lastUsed,
    app: item.scopes.map((scope) => scope.app).join(", "),
    changes: !item.writes ? "Read only" : item.changes === "allow" ? "Allowed" : "Ask first",
    status: item.revoked ? "Revoked" : item.expires <= Date.now() ? "Expired" : "Active",
    // Each scope may share the summary prompt and reports, so name them once, in the consent screen's words.
    access: [
      ...new Set([
        ...item.system,
        ...item.scopes.flatMap((scope) => [
          ...scope.tools ?? [],
          ...scope.content ?? [],
          ...scope.prompts ? ["Summary prompt"] : [],
          ...scope.resources ? ["Reports"] : []
        ]),
        ...grants.filter((grant) => grant.client === item.id).map((grant) => grant.operation + " on " + grant.target)
      ])
    ].join(", ")
  }
}

// Sessions and activity name their client once the client list loads, and show the client ID until then.
function useClientNames() {
  const clients = Option.getOrElse(AsyncResult.value(useAtomValue(mcpClientsAtom)), () => [])

  return new Map(clients.map((item) => [item.id, item.name]))
}

function Clients() {
  const grants = Option.getOrElse(AsyncResult.value(useAtomValue(mcpGrantsAtom)), () => [])

  return (
    <QueryState atom={mcpClientsAtom} name="MCP clients" pending={<CollectionSkeleton />}>
      {(clients) => {
        const byId = new Map(clients.map((item) => [String(item.id), item]))

        return (
          <Collection
            listing={{
              ...mcpList,
              actions: (row) => {
                const item = byId.get(String(row.id))

                return item && <ClientActions client={item} />
              }
            }}
            rows={clients.map((item) => clientRow(item, grants))}
          />
        )
      }}
    </QueryState>
  )
}

function Sessions() {
  const names = useClientNames()

  return (
    <QueryState atom={mcpSessionsAtom} name="MCP sessions" pending={<CollectionSkeleton />}>
      {(sessions) => {
        const rows = sessions.map((item) => ({
          ...item,
          name: names.get(item.client) ?? item.client,
          status: item.closed ? "Closed" : item.expires <= Date.now() ? "Expired" : "Connected"
        }))
        const byId = new Map(rows.map((row) => [String(row.id), row]))

        return (
          <Collection
            listing={{
              ...mcpList,
              key: "sessions",
              empty: {
                ...mcpList.empty,
                title: "No MCP sessions yet",
                guidance: "Sessions appear when a client connects."
              },
              actions: (row) => {
                const item = byId.get(String(row.id))

                return item && <SessionActions session={item} label={item.name + " session"} />
              }
            }}
            rows={rows}
          />
        )
      }}
    </QueryState>
  )
}

function Catalogue() {
  return (
    <QueryState atom={mcpCatalogueAtom} name="app catalog" pending={<CollectionSkeleton />}>
      {(items) => (
        <Collection
          listing={{
            ...catalogueList,
            empty: {
              ...mcpList.empty,
              title: "No app actions to offer",
              guidance: "Installed apps list the actions an MCP client may use here."
            }
          }}
          rows={items.map((item) => ({ ...item, id: item.name, section: item.kind + "s" }))}
        />
      )}
    </QueryState>
  )
}

function Activity() {
  const names = useClientNames()

  return (
    <QueryState atom={mcpHistoryAtom} name="MCP activity" pending={<CollectionSkeleton />}>
      {(history) => (
        <Collection
          listing={{
            ...activityList,
            empty: { ...mcpList.empty, title: "No MCP activity yet", guidance: "Tool calls from clients appear here." }
          }}
          rows={history.map((item) => ({ ...item, clientName: names.get(item.client) ?? item.client }))}
        />
      )}
    </QueryState>
  )
}

const catalogueList = { ...mcpList, key: "catalogue" }
const activityList = { ...mcpList, key: "activity" }

const sections = ["Connections", "App catalog", "Activity"] as const

function McpDashboard() {
  const [section, setSection] = useState<typeof sections[number]>("Connections")
  const catalogue = AsyncResult.value(useAtomValue(mcpCatalogueAtom))
  const history = AsyncResult.value(useAtomValue(mcpHistoryAtom))
  const url = (installation?.origins.mcp ?? location.origin.replace("://console.", "://mcp.")) + "/mcp"
  // A tab stays until its list loads empty.
  const empty = {
    "Connections": false,
    "App catalog": Option.exists(catalogue, (items) => !items.length),
    "Activity": Option.exists(history, (items) => !items.length)
  }
  const groups = sections.filter((label) => !empty[label])
  const current = groups.includes(section) ? section : "Connections"

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-3 px-3 pt-4 @min-[720px]:px-[22px]">
        <div className="mr-auto grid min-w-0 gap-1">
          <h2 className="flex items-center gap-2 font-medium">
            <PlugIcon size={16} className="text-icon" />Connect with OAuth
          </h2>
          <code className="wrap-anywhere text-xs text-fg-muted">{url}</code>
        </div>
        <CopyButton variant="primary" value={url} label="Copy server URL" />
      </div>
      {groups.length > 1 && (
        <div role="group" aria-label="MCP records" className="flex flex-wrap gap-1 px-3 pt-4 @min-[720px]:px-[22px]">
          {groups.map((label) => (
            <Button
              key={label}
              size="sm"
              aria-pressed={label === current}
              variant={label === current ? "secondary" : "ghost"}
              onClick={() => setSection(label)}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto">
        {current === "Connections" && (
          <>
            <Clients />
            <Sessions />
          </>
        )}
        {current === "App catalog" && <Catalogue />}
        {current === "Activity" && <Activity />}
      </div>
    </div>
  )
}
