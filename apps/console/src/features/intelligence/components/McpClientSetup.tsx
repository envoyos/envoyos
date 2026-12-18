import type { registration } from "@envoyos/protocol/Mcp"
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { origins } from "@envoyos/react/Branding"
import { useMutation, useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { ViewMenu } from "@envoyos/ui/filter-menu"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"

import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/records.ts"
import { consentAtom } from "../atoms/intelligence.ts"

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
  const native = catalogue._tag === "Success"
    ? catalogue.value.filter((item) =>
      ["Tools", "Skills", "Resources", "Prompts"].includes(String(item.section)) && typeof item.revision === "number" &&
      typeof item.app === "string" && typeof item.name === "string"
    )
    : []
  const apps = [...new Set(native.map((t) => String(t.app)))]
  const operations = bindings._tag === "Success" ?
    bindings.value.flatMap((row) => {
      const { id, app, revision, target } = row
      if (
        !row.active || typeof id !== "string" || typeof app !== "string" || typeof revision !== "number" ||
        typeof target !== "string" || !Array.isArray(row.operations)
      ) return []
      return row.operations.flatMap((operation: unknown) =>
        typeof operation === "string" ? [{ app, binding: id, revision, target, operation }] : []
      )
    }) :
    []
  const { result, submit } = useMutation(command)
  useSavedChange(result._tag === "Success" && !result.waiting, undefined, () => {
    if (operator.preview) close()
    else if (result._tag === "Success" && Schema.is(receipt)(result.value)) location.replace(result.value.redirect)
  })
  const form = useForm({
    defaultValues: {
      ongoing: false,
      enabled: [] as Array<string>,
      discovery: "Direct",
      selected: [] as Array<string>,
      prompts: false,
      resources: false
    },
    onSubmit: ({ value }) => {
      const grants = operations.filter((g) => value.selected.includes(g.binding + "/" + g.operation))
      const items = native.filter((t) => value.enabled.includes(t.app + "/" + t.revision + "/" + t.name))
      const tools = items.filter((t) => t.section === "Tools")
      const selected = new Set(grants.map((g) => g.app))
      for (const tool of items) selected.add(String(tool.app))
      if (!selected.size) return
      submit({
        key: crypto.randomUUID(),
        value: "",
        row: {
          request,
          ongoing: value.ongoing,
          discovery: value.discovery === "Direct" ? "direct" : "dynamic",
          scopes: [...selected].map((app) => ({
            app,
            resources: value.resources && grants.some((g) => g.app === app),
            prompts: value.prompts && grants.some((g) => g.app === app),
            ...items.some((t) => t.app === app) ?
              {
                revision: Number(items.find((t) => t.app === app)?.revision),
                content: items.filter((t) => t.app === app && t.section !== "Tools").map((t) => String(t.name))
              } :
              {},
            ...(tools.some((tool) => tool.app === app) ?
              {
                tools: tools.filter((t) => t.app === app).map((t) => String(t.name)),
                native: tools.some((t) => t.app === app && t.access === "write") ? "write" as const : "read" as const
              } :
              {})
          })),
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
      className="grid min-w-0 gap-5 px-3 pt-4 pb-16 @min-[720px]:px-[22px]"
      onSubmit={(event) => {
        event.preventDefault()
        if (!result.waiting) void form.handleSubmit()
      }}
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold tracking-tight">Review MCP access</h2>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            type="button"
            variant="ghost"
            disabled={result.waiting}
            onClick={() => submit({ key: crypto.randomUUID(), value: "", row: { request, deny: true } })}
          >
            Cancel
          </Button>
          <form.Subscribe selector={(state) => state.values}>
            {(values) => (
              <Button
                type="submit"
                size="sm"
                loading={result.waiting}
                disabled={!client.fresh || result.waiting || unavailable || loading ||
                  (!values.enabled.length && !values.selected.length)}
              >
                Allow access
              </Button>
            )}
          </form.Subscribe>
        </div>
      </header>
      {(!client.fresh || result._tag === "Failure") && (
        <p role="alert" className="text-danger">
          {client.fresh ? "Couldn’t complete the request. " : "Verify your identity to allow access. "}
          <a href={login} className="underline">Sign in again</a>
        </p>
      )}

      <div className="grid min-w-0 items-start gap-6 @min-[760px]:grid-cols-[minmax(17rem,30%)_minmax(0,1fr)] @min-[960px]:gap-10">
        <div className="grid min-w-0 gap-4">
          <div className="grid min-w-0 gap-2 wrap-anywhere">
            <h3 className="font-semibold">{client.name}</h3>
            <div className="grid gap-1 text-xs">
              <span className="text-fg-muted">Client ID</span>
              <bdi>{client.clientId}</bdi>
            </div>
            <div className="grid gap-1 text-xs">
              <span className="text-fg-muted">Return to</span>
              <bdi>{client.redirect}</bdi>
            </div>
            <p className="text-xs text-fg-muted">
              Only allow access if you started this connection and trust the destination.
            </p>
          </div>
          <div className="grid gap-3 border-y border-hairline py-3">
            <form.Field name="ongoing">
              {(field) => (
                <label className="flex items-start gap-2">
                  <Checkbox
                    checked={field.state.value}
                    onCheckedChange={(checked) => field.handleChange(checked === true)}
                  />
                  <span className="grid gap-1">
                    Stay connected<span className="text-xs text-fg-muted">
                      {field.state.value
                        ? "Renew automatically until revoked or inactive for 90 days."
                        : "Access ends after 15 minutes."}
                    </span>
                  </span>
                </label>
              )}
            </form.Field>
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
          </div>
          {operations.length > 0 && (
            <div className="grid gap-3">
              {(["resources", "prompts"] as const).map((name) => (
                <form.Field key={name} name={name}>
                  {(field) => (
                    <label className="flex cursor-pointer items-center gap-2">
                      <Checkbox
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
        <div className="grid min-w-0 gap-5">
          {(apps.length > 0 || unavailable || loading || !operations.length) && (
            <section className="grid min-w-0 gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-medium">Application access</h3>
                <form.Subscribe selector={(state) => state.values.enabled.length}>
                  {(count) => <span className="text-xs text-fg-muted tabular-nums">{count} selected</span>}
                </form.Subscribe>
              </div>
              {apps.map((app) => (
                <form.Field key={app} name="enabled">
                  {(field) => {
                    const choices = native.filter((t) => t.app === app)
                    const names = choices.map((t) => t.app + "/" + t.revision + "/" + t.name)
                    const rest = field.state.value.filter((n) => !names.includes(n))
                    return (
                      <div className="overflow-hidden rounded-xl border border-hairline">
                        <div className="flex flex-wrap items-center justify-between gap-2 bg-panel/50 px-3 py-2">
                          <AppLabel app={app} />
                          <div className="flex gap-1 text-fg-muted">
                            {["None", "Read only", "All"].map((label) => (
                              <Button
                                type="button"
                                key={label}
                                size="xs"
                                variant="ghost"
                                onClick={() =>
                                  field.handleChange([
                                    ...rest,
                                    ...choices.filter((t) =>
                                      label === "All" || label === "Read only" && t.access === "read"
                                    ).map((t) => t.app + "/" + t.revision + "/" + t.name)
                                  ])}
                              >
                                {label}
                              </Button>
                            ))}
                          </div>
                        </div>
                        <div className="divide-y divide-hairline border-t border-hairline">
                          {choices.map((t) => {
                            const name = t.app + "/" + t.revision + "/" + t.name
                            return (
                              <label
                                key={name}
                                title={String(t.description)}
                                className="flex cursor-pointer items-center gap-2.5 px-3 py-3 hover:bg-hover"
                              >
                                <Checkbox
                                  checked={field.state.value.includes(name)}
                                  onCheckedChange={(checked) =>
                                    field.handleChange(
                                      checked === true
                                        ? [...field.state.value, name]
                                        : field.state.value.filter((n) => n !== name)
                                    )}
                                />
                                <span className="min-w-0 wrap-anywhere" title={String(t.name)}>
                                  {String(t.description ?? t.name)}
                                </span>
                                <span
                                  className={t.access === "write"
                                    ? "ml-auto text-xs text-warning-fg"
                                    : "ml-auto text-xs text-fg-muted"}
                                >
                                  {t.access === "write"
                                    ? "Write tool"
                                    : t.section === "Tools"
                                    ? "Read tool"
                                    : String(t.kind)}
                                </span>
                              </label>
                            )
                          })}
                        </div>
                      </div>
                    )
                  }}
                </form.Field>
              ))}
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
                  <div role="status" className="grid gap-2 rounded-lg border border-hairline p-3">
                    <span className="sr-only">Loading tools</span>
                    <div className="flex items-center justify-between gap-1">
                      <SkeletonBox width="22%" height={14} />
                      <SkeletonBox width="40%" height={24} />
                    </div>
                    <div className="flex h-4 items-center">
                      <SkeletonBox width="35%" height={12} />
                    </div>
                  </div>
                ) :
                !apps.length && !operations.length && (
                  <p className="text-xs text-fg-muted">
                    Enable an app with MCP content or tools or give an app access to a connected account.
                  </p>
                )}
            </section>
          )}
          {operations.length > 0 && (
            <form.Field name="selected">
              {(field) => (
                <fieldset className="grid min-w-0 gap-2">
                  <legend className="mb-2 font-medium">Connected tools</legend>
                  <div className="divide-y divide-hairline overflow-hidden rounded-xl border border-hairline">
                    {operations.map((g) => {
                      const key = g.binding + "/" + g.operation
                      return (
                        <label key={key} className="flex cursor-pointer items-center gap-2.5 px-3 py-3 hover:bg-hover">
                          <Checkbox
                            checked={field.state.value.includes(key)}
                            onCheckedChange={(checked) =>
                              field.handleChange(
                                checked === true
                                  ? [...field.state.value, key]
                                  : field.state.value.filter((k) => k !== key)
                              )}
                          />
                          <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_30%] items-center gap-1 wrap-anywhere @min-[640px]:grid-cols-[minmax(0,1fr)_24%_30%] @min-[640px]:gap-3">
                            <span title={g.operation}>{humanize(g.operation)}</span>
                            <span className="text-right text-xs text-fg-muted @min-[640px]:text-left">
                              <AppLabel app={g.app} />
                            </span>
                            <span className="col-span-full text-xs text-fg-muted @min-[640px]:col-span-1 @min-[640px]:text-right">
                              Target <code>{g.target}</code>
                            </span>
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </fieldset>
              )}
            </form.Field>
          )}
        </div>
      </div>
    </form>
  )
}
