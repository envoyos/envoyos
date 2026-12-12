import { registration } from "@envoyos/protocol/Mcp"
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

import { ViewMenu } from "../../../components/ViewMenu.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

const durations = { "1 hour": 3600, "1 day": 86400, "30 days": 2592000 }
const receipt = Schema.Struct({ token: Schema.String, client: Schema.Struct({ audience: Schema.String }) })

/**
 * One-time credentials stay in the issuing dialog, outside the cached client inventory.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TideClientDialog() {
  const { operator, view } = useScreen()
  const { result: apps } = useQuery(operator.list({ ...view, page: "applications", id: "", before: "" }))
  const command = operator.command("issueTide")
  const { result, submit } = useMutation(command)
  const [open, setOpen] = useState(false)
  const issued = result._tag === "Success" && Schema.is(receipt)(result.value) ? result.value : undefined
  const form = useForm({
    defaultValues: {
      name: "",
      access: "Read only",
      duration: "1 day",
      prompts: true,
      resources: true
    },
    onSubmit: ({ value }) => submit({
      key: crypto.randomUUID(),
      value: "",
      row: {
        name: value.name.trim(),
        app: "tide",
        native: value.access === "Read and write" ? "write" : "read",
        lifetime: durations[value.duration as keyof typeof durations],
        grants: [],
        resources: value.resources,
        prompts: value.prompts
      } satisfies typeof registration.Type
    })
  })

  if (apps._tag !== "Success" || !apps.value.some((app) => app.id === "tide")) return null

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (result.waiting) return
        if (!next) {
          if (issued) operator.list(view).invalidate()
          command.registry.set(command.atom, Atom.Reset)
          form.reset()
        }
        setOpen(next)
      }}
    >
      <DialogTrigger size="sm">New Tide client</DialogTrigger>
      <DialogContent showClose={!result.waiting}>
        <DialogHeader>
          <DialogTitle>{issued ? "Connect your client" : "New Tide client"}</DialogTitle>
          <DialogDescription>
            {issued ? "Save this bearer token now. You won’t see it again." : "Allow an MCP client to use Tide tools."}
          </DialogDescription>
        </DialogHeader>
        {issued ?
          (
            <>
              <DialogBody className="grid gap-3 text-sm">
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
              <DialogFooter>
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
              <DialogBody className="grid gap-3 text-sm">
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
                <form.Field name="access">
                  {(field) => (
                    <div className="flex items-center justify-between">
                      Access
                      <ViewMenu
                        label="Access"
                        value={field.state.value}
                        options={["Read only", "Read and write"]}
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
                        {name === "resources" ? "Rules and account context" : "Agent prompts"}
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
              <DialogFooter>
                <DialogClose type="button" variant="ghost" disabled={result.waiting}>Cancel</DialogClose>
                <Button type="submit" disabled={result.waiting}>
                  {result.waiting ? "Creating…" : "Create client"}
                </Button>
              </DialogFooter>
            </form>
          )}
      </DialogContent>
    </Dialog>
  )
}
