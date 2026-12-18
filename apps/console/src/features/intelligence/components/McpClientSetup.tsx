/**
 * Request-specific OAuth consent. Grant only the choices still present at submission.
 * @stability unstable
 * @since 0.0.1
 */
import { consentLimits, type registration } from "@envoyos/protocol/Mcp"
import { origins } from "@envoyos/react/Branding"
import { useMutation, useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { ViewMenu } from "@envoyos/ui/filter-menu"
import { KeyRoundIcon, MonitorIcon, ShieldCheckIcon } from "@envoyos/ui/icons"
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
    defaultValues: {
      ongoing: false,
      discovery: "Direct",
      selected: [] as Array<string>,
      prompts: false,
      resources: false
    },
    onSubmit: ({ value }) => {
      if (pending._tag !== "Success" || !pending.value.fresh || unavailable || loading || result.waiting) return

      const { grants, items, apps, limit } = selection(value.selected)
      if (!apps.size || limit) return

      submit({
        key: crypto.randomUUID(),
        value: "",
        row: {
          request,
          ongoing: value.ongoing,
          discovery: value.discovery === "Direct" ? "direct" : "dynamic",
          scopes: [...apps].map((app) => {
            const permissions = items.filter((item) => item.app === app)
            const tools = permissions.filter((item) => item.kind === "Tool")
            const connected = grants.some((grant) => grant.app === app)

            return {
              app,
              resources: value.resources && connected,
              prompts: value.prompts && connected,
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
          const { selected, grants, items, limit } = selection(keys)
          const writes = items.filter((item) => item.write).length
          const connected = grants.length > 0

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
                  className="grid min-w-0 items-center gap-4 rounded-xl border border-hairline bg-panel p-4 wrap-anywhere @min-[780px]:grid-cols-[1fr_1.5fr_1fr]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-hairline bg-bg">
                      <MonitorIcon size={18} className="text-icon" />
                    </span>
                    <div className="grid min-w-0 gap-1">
                      <h3 className="text-sm font-semibold">
                        <bdi>{client.name}</bdi>
                      </h3>
                      <span className="text-xs text-fg-muted">
                        Client ID <bdi>{client.clientId}</bdi>
                      </span>
                    </div>
                  </div>
                  <div className="grid min-w-0 gap-1 text-xs @min-[780px]:border-x @min-[780px]:border-hairline @min-[780px]:px-5">
                    <span>
                      Return to <bdi className="font-medium">{client.redirect}</bdi>
                    </span>
                    <p className="text-fg-muted">Continue only if you started this request and trust this address.</p>
                  </div>
                  <form.Field name="ongoing">
                    {(field) => (
                      <label className="flex cursor-pointer items-start gap-2.5">
                        <Checkbox
                          checked={field.state.value}
                          onCheckedChange={(checked) => field.handleChange(checked === true)}
                        />
                        <span className="grid gap-1">
                          Stay connected
                          <span className="text-xs text-fg-muted">
                            {field.state.value
                              ? "Renews until revoked or inactive for 90 days."
                              : "Access ends after 15 minutes."}
                          </span>
                        </span>
                      </label>
                    )}
                  </form.Field>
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
                      change={(next, all) => {
                        form.setFieldValue("selected", next)
                        if (all && operations.length) {
                          form.setFieldValue("resources", true)
                          form.setFieldValue("prompts", true)
                        } else if (!operations.some(({ key }) => next.includes(key))) {
                          form.setFieldValue("resources", false)
                          form.setFieldValue("prompts", false)
                        }
                      }}
                    />
                  )}
                {!loading && !unavailable && operations.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-xs text-fg-muted">
                    <form.Field name="discovery">
                      {(field) => (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          Tool discovery
                          <ViewMenu
                            label="Discovery"
                            value={field.state.value}
                            options={["Direct", "Dynamic"]}
                            change={field.handleChange}
                          />
                        </div>
                      )}
                    </form.Field>
                    {(["resources", "prompts"] as const).map((name) => (
                      <form.Field key={name} name={name}>
                        {(field) => (
                          <label className="flex cursor-pointer items-center gap-2.5 has-disabled:cursor-default">
                            <Checkbox
                              disabled={!connected}
                              checked={field.state.value}
                              onCheckedChange={(checked) => field.handleChange(checked === true)}
                            />
                            {name === "resources" ? "Connected reports" : "Summary prompt"}
                          </label>
                        )}
                      </form.Field>
                    ))}
                  </div>
                )}
              </div>
            </>
          )
        }}
      </form.Subscribe>
    </form>
  )
}
