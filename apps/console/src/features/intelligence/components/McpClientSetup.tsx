/**
 * Request-specific OAuth consent. Grant only the choices still present at submission.
 * @stability unstable
 * @since 0.0.1
 */
import { consentLimits, type registration } from "@envoyos/protocol/Mcp"
import { origins } from "@envoyos/react/Branding"
import { useMutation, useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { ArrowUpRightIcon, KeyRoundIcon, MonitorIcon, ShieldCheckIcon } from "@envoyos/ui/icons"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"

import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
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
  const { operator, view } = useScreen()
  const command = operator.command("consentMcp")
  const atom = consentAtom(request)
  const { result: pending } = useQuery({
    atom,
    registry: command.registry,
    app: "system",
    resource: "consent",
    invalidate: () => command.registry.refresh(atom)
  })
  const { result: catalogue, refresh: refreshTools } = useQuery(operator.list({ ...view, id: "", before: "" }))
  const { result: bindings, refresh: refreshBindings } = useQuery(
    operator.list({ ...view, page: "bindings", id: "", before: "" })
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

  useSavedChange(result._tag === "Success" && !result.waiting, undefined, () => {
    if (operator.preview) close()
    else if (result._tag === "Success" && Schema.is(receipt)(result.value)) location.replace(result.value.redirect)
  })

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
        } satisfies typeof registration.Type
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
      className="min-w-0 px-3 pb-16 @min-[720px]:px-[22px]"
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
              <header className="sticky top-0 z-10 mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-bg py-3">
                <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight">
                  <ShieldCheckIcon size={18} className="text-icon" />Review MCP access
                </h2>
                <div className="flex w-full items-center justify-end gap-2 @min-[620px]:w-auto">
                  <span role="status" className="mr-auto min-w-0 text-xs text-fg-muted tabular-nums @min-[620px]:mr-2">
                    <span>{selected.size} selected</span>{" "}
                    {writes > 0 && (
                      <span className="block text-warning-fg @min-[380px]:ml-2 @min-[380px]:inline">
                        {writes} write {writes === 1 ? "tool" : "tools"}
                      </span>
                    )}
                  </span>
                  <Button
                    size="sm"
                    type="button"
                    variant="ghost"
                    disabled={result.waiting}
                    onClick={() => submit({ key: crypto.randomUUID(), value: "", row: { request, deny: true } })}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    loading={result.waiting}
                    disabled={!client.fresh || result.waiting || unavailable || loading || !selected.size || !!limit}
                  >
                    Allow access
                  </Button>
                </div>
                {limit && <p role="alert" className="w-full text-xs text-warning-fg">{limit}</p>}
              </header>
              {(!client.fresh || result._tag === "Failure") && (
                <p role="alert" className="mb-4 text-danger">
                  {client.fresh ? "Couldn’t complete the request. " : "Verify your identity to allow access. "}
                  <a href={login} className="underline">Sign in again</a>
                </p>
              )}
              <div className={"grid min-w-0 gap-5 " + (limit ? "[--review-header:73px]" : "[--review-header:49px]")}>
                <section
                  aria-label="Client"
                  className="mx-auto my-2 flex w-full max-w-md min-w-0 flex-col items-center gap-3 rounded-2xl border border-hairline bg-panel p-4 pt-5 wrap-anywhere"
                >
                  <span className="grid size-12 place-items-center rounded-2xl bg-accent-solid/10 text-accent">
                    <MonitorIcon size={24} />
                  </span>
                  <h3 className="max-w-full text-center text-base font-semibold tracking-tight">
                    <bdi>{client.name}</bdi>
                  </h3>
                  <dl className="mt-1 grid w-full min-w-0 gap-3 rounded-xl bg-bg px-3.5 py-3 text-xs">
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
            </>
          )
        }}
      </form.Subscribe>
    </form>
  )
}
