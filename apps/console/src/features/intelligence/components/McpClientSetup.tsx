import { registration } from "@envoyos/protocol/Mcp"
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { useMutation, useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { ViewMenu } from "@envoyos/ui/filter-menu"
import { Input } from "@envoyos/ui/input"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { Atom } from "effect/reactivity"

import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/records.ts"

const durations = { "1 hour": 3600, "1 day": 86400, "30 days": 2592000 }
const receipt = Schema.Struct({ token: Schema.String, client: Schema.Struct({ audience: Schema.String }) })

/**
 * One-time credentials stay in the issuing dialog, outside the cached client inventory.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function McpClientSetup({ close }: { close: () => void }) {
  const { operator, view } = useScreen()
  const { result: catalogue, refresh: refreshTools } = useQuery(operator.list({ ...view, id: "", before: "" }))
  const { result: bindings, refresh: refreshBindings } = useQuery(
    operator.list({ ...view, page: "bindings", id: "", before: "" })
  )
  const unavailable = catalogue._tag === "Failure" || bindings._tag === "Failure"
  const loading = catalogue._tag === "Initial" || bindings._tag === "Initial"
  const native = catalogue._tag === "Success"
    ? catalogue.value.filter((item) =>
      item.section === "Tools" && typeof item.app === "string" && typeof item.name === "string"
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
  const command = operator.command("issueMcp")
  const { result, submit } = useMutation(command)
  const issued = result._tag === "Success" && Schema.is(receipt)(result.value) ? result.value : undefined
  useSavedChange(!!issued && !result.waiting)
  const form = useForm({
    defaultValues: {
      name: "",
      enabled: [] as Array<string>,
      discovery: "Direct",
      selected: [] as Array<string>,
      duration: "1 day",
      prompts: true,
      resources: true
    },
    onSubmit: ({ value }) => {
      const grants = operations.filter((g) => value.selected.includes(g.binding + "/" + g.operation))
      const tools = native.filter((t) => value.enabled.includes(String(t.name)))
      const selected = new Set(grants.map((g) => g.app))
      for (const tool of tools) selected.add(String(tool.app))
      if (!selected.size) return
      submit({
        key: crypto.randomUUID(),
        value: "",
        row: {
          name: value.name.trim(),
          discovery: value.discovery === "Direct" ? "direct" : "dynamic",
          scopes: [...selected].map((app) => ({
            app,
            resources: value.resources,
            prompts: value.prompts,
            ...(tools.some((tool) => tool.app === app) ?
              {
                tools: tools.filter((t) => t.app === app).map((t) => String(t.name)),
                native: tools.some((t) => t.app === app && t.access === "write") ? "write" as const : "read" as const
              } :
              {})
          })),
          lifetime: durations[value.duration as keyof typeof durations],
          grants
        } satisfies typeof registration.Type
      })
    }
  })

  function finish() {
    command.registry.set(command.atom, Atom.Reset)
    close()
  }

  if (issued) {
    return (
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open) finish()
        }}
      >
        <DialogContent className="sm:w-[460px]">
          <DialogHeader>
            <DialogTitle>Connect your client</DialogTitle>
            <DialogDescription>Save this bearer token now. You won’t see it again.</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
            <label className="grid gap-1.5">
              Endpoint
              <Input
                readOnly
                value={issued.client.audience}
                onFocus={(event) => event.currentTarget.select()}
              />
            </label>
            <label className="grid gap-1.5">
              Bearer token
              <Input readOnly value={issued.token} onFocus={(event) => event.currentTarget.select()} />
            </label>
          </DialogBody>
          <DialogFooter className="flex-row justify-end border-t border-hairline pt-3 pb-4 max-sm:[&_button]:h-9">
            <DialogClose>Done</DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <form
      aria-label="New MCP client"
      className="grid min-w-0 gap-5 px-3 pt-4 pb-16 @min-[720px]:px-[22px]"
      onSubmit={(event) => {
        event.preventDefault()
        if (!result.waiting) void form.handleSubmit()
      }}
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold tracking-tight">New MCP client</h2>
        <div className="flex items-center gap-2">
          <Button size="sm" type="button" variant="ghost" disabled={result.waiting} onClick={finish}>Cancel</Button>
          <form.Subscribe selector={(state) => state.values}>
            {(values) => (
              <Button
                type="submit"
                size="sm"
                loading={result.waiting}
                disabled={result.waiting || !values.name.trim() || (!values.enabled.length && !values.selected.length)}
              >
                Create client
              </Button>
            )}
          </form.Subscribe>
        </div>
      </header>
      {result._tag === "Failure" && (
        <p role="alert" className="text-danger">
          Couldn’t create this client. Verify your owner session and try again.
        </p>
      )}

      <div className="grid min-w-0 items-start gap-6 @min-[760px]:grid-cols-[minmax(17rem,30%)_minmax(0,1fr)] @min-[960px]:gap-10">
        <div className="grid min-w-0 gap-4">
          <form.Field name="name" validators={{ onChange: Schema.toStandardSchemaV1(registration.fields.name) }}>
            {(field) => (
              <label className="grid gap-2 font-medium">
                Client name
                <Input
                  autoFocus
                  required
                  maxLength={100}
                  placeholder="Local editor"
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.currentTarget.value)}
                />
                {!field.state.meta.isValid && <span className="text-xs text-danger">Enter a client name.</span>}
              </label>
            )}
          </form.Field>

          <div className="grid gap-2 border-y border-hairline py-3">
            <form.Field name="duration">
              {(field) => (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  Expires in
                  <ViewMenu
                    label="Expires in"
                    value={field.state.value}
                    options={Object.keys(durations)}
                    change={field.handleChange}
                  />
                </div>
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
          <div className="grid gap-3">
            {(["resources", "prompts"] as const).map((name) => (
              <form.Field key={name} name={name}>
                {(field) => (
                  <label className="flex cursor-pointer items-center gap-2">
                    <Checkbox
                      checked={field.state.value}
                      onCheckedChange={(checked) => field.handleChange(checked === true)}
                    />
                    {name === "resources" ? "Resources and skills" : "Agent prompts"}
                  </label>
                )}
              </form.Field>
            ))}
          </div>
        </div>
        <div className="grid min-w-0 gap-5">
          {(apps.length > 0 || unavailable || loading || !operations.length) && (
            <section className="grid min-w-0 gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-medium">Application tools</h3>
                <form.Subscribe selector={(state) => state.values.enabled.length}>
                  {(count) => <span className="text-xs text-fg-muted tabular-nums">{count} selected</span>}
                </form.Subscribe>
              </div>
              {apps.map((app) => (
                <form.Field key={app} name="enabled">
                  {(field) => {
                    const choices = native.filter((t) => t.app === app)
                    const names = choices.map((t) => String(t.name))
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
                                    ).map((t) => String(t.name))
                                  ])}
                              >
                                {label}
                              </Button>
                            ))}
                          </div>
                        </div>
                        <div className="divide-y divide-hairline border-t border-hairline">
                          {choices.map((t) => {
                            const name = String(t.name)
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
                                <span className="min-w-0 wrap-anywhere" title={name}>{humanize(name)}</span>
                                <span className="ml-auto text-xs text-fg-muted">{humanize(String(t.access))}</span>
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
                    Enable an app with MCP tools or give an app access to a connected account.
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
