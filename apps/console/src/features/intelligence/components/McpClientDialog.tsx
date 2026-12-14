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
  DialogTitle,
  DialogTrigger
} from "@envoyos/ui/dialog"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { Atom } from "effect/reactivity"
import { useState } from "react"

import { ViewMenu } from "@envoyos/ui/filter-menu"
import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"

const durations = { "1 hour": 3600, "1 day": 86400, "30 days": 2592000 }
const receipt = Schema.Struct({ token: Schema.String, client: Schema.Struct({ audience: Schema.String }) })

/**
 * One-time credentials stay in the issuing dialog, outside the cached client inventory.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function McpClientDialog() {
  const { operator, view } = useScreen()
  const { result: catalogue } = useQuery(operator.list({ ...view, id: "", before: "" }))
  const { result: bindings } = useQuery(operator.list({ ...view, page: "bindings", id: "", before: "" }))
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
  const [open, setOpen] = useState(false)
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

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (result.waiting) return
        if (!next) {
          command.registry.set(command.atom, Atom.Reset)
          form.reset()
        }
        setOpen(next)
      }}
    >
      <DialogTrigger size="sm">New MCP client</DialogTrigger>
      <DialogContent className="sm:w-[460px]" showClose={!result.waiting}>
        <DialogHeader>
          <DialogTitle>{issued ? "Connect your client" : "New MCP client"}</DialogTitle>
          <DialogDescription>
            {issued
              ? "Save this bearer token now. You won’t see it again."
              : "Choose the tools this client can use across apps."}
          </DialogDescription>
        </DialogHeader>
        {issued ?
          (
            <>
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
            </>
          ) :
          (
            <form
              onSubmit={(event) => {
                event.preventDefault()
                void form.handleSubmit()
              }}
            >
              <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
                <form.Field name="name" validators={{ onChange: Schema.toStandardSchemaV1(registration.fields.name) }}>
                  {(field) => (
                    <label className="grid gap-1.5">
                      Client name
                      <Input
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
                {apps.map((app) => (
                  <form.Field key={app} name="enabled">
                    {(field) => {
                      const choices = native.filter((t) => t.app === app)
                      const names = choices.map((t) => String(t.name))
                      const rest = field.state.value.filter((n) => !names.includes(n))
                      return (
                        <div className="grid gap-2 rounded-lg border border-hairline p-3">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <AppLabel app={app} />
                            <div className="flex gap-0.5 rounded-md bg-field p-0.5">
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
                          <details>
                            <summary className="cursor-pointer text-xs text-fg-muted">
                              {names.filter((n) => field.state.value.includes(n)).length} of {names.length}{" "}
                              {names.length === 1 ? "tool" : "tools"} selected
                            </summary>
                            <div className="mt-2 grid max-h-44 gap-2 overflow-auto">
                              {choices.map((t) => {
                                const name = String(t.name)
                                return (
                                  <label key={name} title={String(t.description)} className="flex items-center gap-2">
                                    <Checkbox
                                      checked={field.state.value.includes(name)}
                                      onCheckedChange={(checked) =>
                                        field.handleChange(
                                          checked === true
                                            ? [...field.state.value, name]
                                            : field.state.value.filter((n) => n !== name)
                                        )}
                                    />
                                    <span className="min-w-0 truncate">{name}</span>
                                    <span className="ml-auto text-xs text-fg-muted">{String(t.access)}</span>
                                  </label>
                                )
                              })}
                            </div>
                          </details>
                        </div>
                      )
                    }}
                  </form.Field>
                ))}
                {operations.length > 0 && (
                  <form.Field name="selected">
                    {(field) => (
                      <fieldset className="grid min-w-0 max-h-44 gap-2 overflow-auto">
                        <legend className="mb-2 font-medium">Connected tools</legend>
                        {operations.map((g) => {
                          const key = g.binding + "/" + g.operation
                          return (
                            <label key={key} className="flex items-center gap-2">
                              <Checkbox
                                checked={field.state.value.includes(key)}
                                onCheckedChange={(checked) =>
                                  field.handleChange(
                                    checked === true
                                      ? [...field.state.value, key]
                                      : field.state.value.filter((k) => k !== key)
                                  )}
                              />
                              <span>
                                {g.app} / {g.operation} <span className="text-fg-muted">{g.target}</span>
                              </span>
                            </label>
                          )
                        })}
                      </fieldset>
                    )}
                  </form.Field>
                )}
                {!apps.length && !operations.length && (
                  <p>Enable an application with MCP tools or grant an application access to a connection first.</p>
                )}
                <form.Field name="discovery">
                  {(field) => (
                    <div className="flex items-center justify-between">
                      Connected tool discovery<ViewMenu
                        label="Discovery"
                        value={field.state.value}
                        options={["Direct", "Dynamic"]}
                        change={field.handleChange}
                      />
                    </div>
                  )}
                </form.Field>
                <form.Field name="duration">
                  {(field) => (
                    <div className="flex items-center justify-between">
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
                {(["resources", "prompts"] as const).map((name) => (
                  <form.Field key={name} name={name}>
                    {(field) => (
                      <label className="flex items-center gap-2">
                        <Checkbox
                          checked={field.state.value}
                          onCheckedChange={(checked) => field.handleChange(checked === true)}
                        />
                        {name === "resources" ? "Resources and skills" : "Agent prompts"}
                      </label>
                    )}
                  </form.Field>
                ))}
                {result._tag === "Failure" && (
                  <p role="alert" className="text-danger">
                    Couldn’t create this client. Verify your owner session and try again.
                  </p>
                )}
              </DialogBody>
              <DialogFooter className="flex-row justify-end border-t border-hairline pt-3 pb-4 max-sm:[&_button]:h-9">
                <DialogClose size="md" type="button" variant="ghost" disabled={result.waiting}>Cancel</DialogClose>
                <form.Subscribe selector={(state) => state.values}>
                  {(values) => (
                    <Button
                      type="submit"
                      disabled={result.waiting || (!values.enabled.length && !values.selected.length)}
                    >
                      {result.waiting ? "Creating…" : "Create client"}
                    </Button>
                  )}
                </form.Subscribe>
              </DialogFooter>
            </form>
          )}
      </DialogContent>
    </Dialog>
  )
}
