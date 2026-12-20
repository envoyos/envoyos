/**
 * Request-specific OAuth consent. Grant only the choices still present at submission.
 * @stability unstable
 * @since 0.0.1
 */
import { consentLimits, type mcpRegistration } from "@envoyos/protocol/Mcp"
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { installation, origins } from "@envoyos/react/Branding"
import { useMutation, useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { ArrowUpRightIcon, KeyRoundIcon, MonitorIcon, ShieldCheckIcon } from "@envoyos/ui/icons"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useForm } from "@tanstack/react-form"
import { useRouteContext } from "@tanstack/react-router"
import { Schema } from "effect"

import { useEffect, useEffectEvent } from "react"

import type { ConsoleContext } from "../../../routes/__root.tsx"
import { consentAtom } from "../atoms/intelligence.ts"
import { applicationPermissions, connectedPermissions } from "../model/mcpPermissions.ts"
import { McpPermissions } from "./McpPermissions.tsx"

const receipt = Schema.Struct({ redirect: Schema.String })

/**
 * Review the requesting client and delegate only the selected operations and content.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function McpClientSetup({ request, close }: { request: string; close: () => void }) {
  const { operator }: ConsoleContext = useRouteContext({ from: "__root__" })
  const view = { page: "mcp", since: "1h", mode: "all", id: "", before: "" } as const
  const command = operator.command("consentMcp")
  const atom = consentAtom(request)
  const { result: pending } = useQuery({
    atom,
    registry: command.registry,
    app: "system",
    resource: "consent",
    invalidate: () => command.registry.refresh(atom)
  })
  const { result: catalogue, refresh: refreshTools } = useQuery(operator.list(view))
  const { result: bindings, refresh: refreshBindings } = useQuery(
    operator.list({ ...view, page: "bindings" })
  )
  const unavailable = catalogue._tag === "Failure" || bindings._tag === "Failure"
  const loading = catalogue._tag === "Initial" || bindings._tag === "Initial"
  const native = applicationPermissions(catalogue._tag === "Success" ? catalogue.value : [])
  const operations = connectedPermissions(bindings._tag === "Success" ? bindings.value : [])
  const available = new Set([...native, ...operations].map(({ key }) => key))

  function selection(keys: ReadonlyArray<string>) {
    const selected = new Set(keys.filter((key) => available.has(key)))
    const grants = operations.filter(({ key }) => selected.has(key)).map(({ grant }) => grant)
    const items = native.filter(({ key }) => selected.has(key))
    const apps = new Set([...grants, ...items].map(({ app }) => app))
    const limit = apps.size > consentLimits.apps
      ? "Select up to " + consentLimits.apps + " apps per client, including connected tools."
      : grants.length > consentLimits.operations
      ? "Select up to " + consentLimits.operations + " connected tools per client."
      : undefined

    return { selected, grants, items, apps, limit }
  }

  const { result, submit } = useMutation(command)

  const finish = useEffectEvent(() => {
    if (operator.preview) {
      operator.list(view).invalidate()
      close()
    } else if (result._tag === "Success" && Schema.is(receipt)(result.value)) location.replace(result.value.redirect)
  })

  useEffect(() => {
    if (result._tag === "Success" && !result.waiting) finish()
  }, [result._tag, result.waiting])

  const form = useForm({
    defaultValues: { selected: [] as Array<string> },
    onSubmit: ({ value }) => {
      if (pending._tag !== "Success" || !pending.value.fresh || unavailable || loading || result.waiting) return

      const { grants, items, apps, limit } = selection(value.selected)
      if (!apps.size || limit) return

      submit({
        key: crypto.randomUUID(),
        value: "",
        row: {
          request,
          ongoing: true,
          discovery: "dynamic",
          scopes: [...apps].map((app) => {
            const permissions = items.filter((item) => item.app === app)
            const tools = permissions.filter((item) => item.kind === "Tool")
            const connected = grants.some((grant) => grant.app === app)

            return {
              app,
              resources: connected,
              prompts: connected,
              ...(permissions.length && {
                revision: permissions[0].revision,
                content: permissions.filter((item) => item.kind !== "Tool").map((item) => item.name)
              }),
              ...(tools.length && {
                tools: tools.map((tool) => tool.name),
                native: tools.some((tool) => tool.write) ? "write" as const : "read" as const
              })
            }
          }),
          grants
        } satisfies typeof mcpRegistration.Type
      })
    }
  })

  if (pending._tag === "Initial") return <div role="status" className="p-5">Loading access request…</div>
  if (pending._tag === "Failure") {
    return <p role="alert" className="p-5">This request is unavailable. Start a new connection from your client.</p>
  }

  const client = pending.value
  const login = origins("app").api + "/system/login?destination=console&authorize=" + request

  return (
    <form
      aria-label="Review MCP access"
      className="@container min-w-0"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Subscribe selector={(state) => state.values.selected}>
        {(keys) => {
          const { selected, items, limit } = selection(keys)
          const writes = items.filter((item) => item.write).length

          return (
            <>
              {(!client.fresh || result._tag === "Failure") && (
                <p role="alert" className="px-4 pt-4 text-danger">
                  {client.fresh ? "Couldn’t complete the request. " : "Verify your identity to allow access. "}
                  <a href={login} className="underline">Sign in again</a>
                </p>
              )}
              <div className="grid min-w-0 gap-6 px-3 py-6 @min-[480px]:p-6">
                <section aria-label="Client" className="flex min-w-0 flex-col items-center gap-2 wrap-anywhere">
                  <div className="mb-2 flex items-center" aria-hidden="true">
                    <span className="grid size-14 place-items-center rounded-2xl border border-hairline bg-panel text-accent shadow-sm">
                      <MonitorIcon size={26} />
                    </span>
                    <span className="w-6 border-t border-dashed border-icon" />
                    <ShieldCheckIcon size={18} className="mx-1 text-fg-muted" />
                    <span className="w-6 border-t border-dashed border-icon" />
                    <span className="grid size-14 place-items-center rounded-2xl border border-hairline bg-panel shadow-sm">
                      <IdentityMark app="home" size={34} />
                    </span>
                  </div>
                  <h1 className="max-w-full text-center text-xl font-semibold tracking-tight">
                    <bdi>{client.name}</bdi>
                  </h1>
                  <p className="text-center text-fg-muted">
                    Requests MCP access to{" "}
                    <strong className="font-medium text-fg">{installation?.name ?? "your workspace"}</strong>
                  </p>
                  <dl className="mt-3 grid w-full min-w-0 gap-3 rounded-xl bg-panel px-4 py-3 text-xs">
                    <div className="flex flex-col gap-1.5 @min-[480px]:flex-row @min-[480px]:justify-between">
                      <dt className="flex shrink-0 items-center gap-2 text-fg-muted">
                        <KeyRoundIcon size={14} />Client ID
                      </dt>
                      <dd className="font-mono @min-[480px]:text-end">
                        <bdi dir="ltr">{client.clientId}</bdi>
                      </dd>
                    </div>
                    <div className="flex flex-col gap-1.5 @min-[480px]:flex-row @min-[480px]:justify-between">
                      <dt className="flex shrink-0 items-center gap-2 text-fg-muted">
                        <ArrowUpRightIcon size={14} />Return address
                      </dt>
                      <dd className="font-mono @min-[480px]:text-end">
                        <bdi dir="ltr">{client.redirect}</bdi>
                      </dd>
                    </div>
                  </dl>
                </section>
                {unavailable ?
                  (
                    <div role="alert" className="flex flex-wrap items-center gap-2 text-xs">
                      Couldn’t load all tools.
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          if (catalogue._tag === "Failure") refreshTools()
                          if (bindings._tag === "Failure") refreshBindings()
                        }}
                      >
                        Retry
                      </Button>
                    </div>
                  ) :
                  loading ?
                  (
                    <div role="status" className="grid gap-4">
                      <span className="sr-only">Loading tools</span>
                      <SkeletonBox width="50%" height={32} />
                      <SkeletonBox width="100%" height={220} />
                    </div>
                  ) :
                  !available.size ?
                  (
                    <div className="grid justify-items-center gap-2 rounded-xl border border-hairline px-4 py-10 text-center">
                      <KeyRoundIcon size={20} className="text-icon" />
                      <p className="font-medium">No permissions available</p>
                      <p className="text-xs text-fg-muted">
                        Enable MCP in an app or grant access to a connected account.
                      </p>
                    </div>
                  ) :
                  (
                    <McpPermissions
                      items={native}
                      connected={operations}
                      selected={selected}
                      change={(next) => form.setFieldValue("selected", next)}
                    />
                  )}
              </div>
              <header className="sticky bottom-0 z-10 rounded-b-2xl border-t border-hairline bg-panel px-3 py-3 @min-[480px]:px-6">
                <div className="flex w-full flex-wrap items-center justify-end gap-2">
                  <span role="status" className="mr-auto min-w-0 text-xs text-fg-muted tabular-nums">
                    <span>{selected.size} selected</span>{" "}
                    {writes > 0 && (
                      <span className="block text-warning-fg @min-[380px]:ml-2 @min-[380px]:inline">
                        {writes} write {writes === 1 ? "tool" : "tools"}
                      </span>
                    )}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={result.waiting}
                    onClick={() => submit({ key: crypto.randomUUID(), value: "", row: { request, deny: true } })}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    loading={result.waiting}
                    disabled={!client.fresh || result.waiting || unavailable || loading || !selected.size || !!limit}
                  >
                    Allow access
                  </Button>
                </div>
                {limit && <p role="alert" className="w-full text-xs text-warning-fg">{limit}</p>}
              </header>
            </>
          )
        }}
      </form.Subscribe>
    </form>
  )
}
