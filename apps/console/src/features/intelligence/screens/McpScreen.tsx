/**
 * Keep active connections and revocation in reach as the app catalog grows.
 * @stability unstable
 * @since 0.0.1
 */
import type { McpGrant } from "@envoyos/api/Mcp"
import type { client } from "@envoyos/protocol/Mcp"
import { AppIdentities } from "@envoyos/react-host/AppLabel"
import { installation } from "@envoyos/react/Branding"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { CopyIcon, PlugIcon } from "@envoyos/ui/icons"
import { useRouteContext, useRouter, useRouterState } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Collection } from "../../../components/Collection.tsx"
import { CollectionSkeleton } from "../../../components/CollectionSkeleton.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useInstalledApps } from "../../../hooks/useInstalledApps.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { mcpCatalogueAtom, mcpClientsAtom, mcpGrantsAtom, mcpHistoryAtom, mcpSessionsAtom } from "../atoms/mcp.ts"
import { ClientActions, SessionActions } from "../components/McpActions.tsx"
import { McpClientSetup } from "../components/McpClientSetup.tsx"
import { RowActionsContext } from "../components/RowActions.tsx"

/**
 * The MCP dashboard, or the consent screen when the URL carries an authorization request.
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
  const { identities } = useInstalledApps()

  return (
    <main className="@container flex h-dvh flex-col overflow-auto bg-sidebar px-2 py-4 text-[13px] font-[450] text-fg tracking-[-.01em] sm:px-5 sm:py-10 [&_:is(button,summary)]:cursor-pointer">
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

function clientRow(item: typeof client.Type, grants: ReadonlyArray<typeof McpGrant.Type>) {
  return {
    ...item,
    lastUse: item.lastUsed,
    app: item.scopes.map((scope) => scope.app).join(", "),
    status: item.revoked ? "Revoked" : item.expires <= Date.now() ? "Expired" : "Active",
    access: [
      ...item.scopes.flatMap((scope) => [
        ...scope.tools ?? [],
        ...scope.content ?? [],
        ...scope.prompts ? ["Summarize"] : [],
        ...scope.resources ? ["Reports"] : []
      ]),
      ...grants.filter((grant) => grant.client === item.id).map((grant) => grant.operation + " on " + grant.target)
    ].join(", ")
  }
}

// Sessions and activity name their client once the client list loads, and show the client ID until then.
function useClientNames() {
  const clients = Option.getOrElse(AsyncResult.value(useAtomValue(mcpClientsAtom)), () => [])

  return new Map(clients.map((item) => [item.id, item.name]))
}

function Clients() {
  const screen = useScreen()
  const grants = Option.getOrElse(AsyncResult.value(useAtomValue(mcpGrantsAtom)), () => [])

  return (
    <QueryState atom={mcpClientsAtom} name="MCP clients" pending={<CollectionSkeleton />}>
      {(clients) => {
        const byId = new Map(clients.map((item) => [String(item.id), item]))

        return (
          <RowActionsContext
            value={(row) => {
              const item = byId.get(String(row.id))
              return item && <ClientActions client={item} />
            }}
          >
            <Collection {...screen} rows={clients.map((item) => clientRow(item, grants))} />
          </RowActionsContext>
        )
      }}
    </QueryState>
  )
}

function Sessions() {
  const screen = useScreen()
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
          <RowActionsContext
            value={(row) => {
              const item = byId.get(String(row.id))
              return item && <SessionActions session={item} label={item.name + " session"} />
            }}
          >
            <Collection {...screen} rows={rows} />
          </RowActionsContext>
        )
      }}
    </QueryState>
  )
}

function Catalogue() {
  const screen = useScreen()

  return (
    <QueryState atom={mcpCatalogueAtom} name="app catalog" pending={<CollectionSkeleton />}>
      {(items) => (
        <Collection {...screen} rows={items.map((item) => ({ ...item, id: item.name, section: item.kind + "s" }))} />
      )}
    </QueryState>
  )
}

function Activity() {
  const screen = useScreen()
  const names = useClientNames()

  return (
    <QueryState atom={mcpHistoryAtom} name="MCP activity" pending={<CollectionSkeleton />}>
      {(history) => (
        <Collection
          {...screen}
          rows={history.map((item) => ({ ...item, clientName: names.get(item.client) ?? item.client }))}
        />
      )}
    </QueryState>
  )
}

const sections = ["Connections", "App catalog", "Activity"] as const

function McpDashboard({ open }: { open: () => void }) {
  const { operator, notify } = useScreen()
  const [section, setSection] = useState<typeof sections[number]>("Connections")
  const catalogue = AsyncResult.value(useAtomValue(mcpCatalogueAtom))
  const history = AsyncResult.value(useAtomValue(mcpHistoryAtom))
  const url = operator.preview
    ? "https://mcp.example.invalid/mcp"
    : (installation?.origins.mcp ?? location.origin.replace("://console.", "://mcp.")) + "/mcp"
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
