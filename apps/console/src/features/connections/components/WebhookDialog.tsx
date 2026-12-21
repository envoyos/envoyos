/**
 * Register incoming relays and outgoing subscriptions, or rotate one key.
 * @stability unstable
 * @since 0.0.1
 */
import { signingKey } from "@envoyos/protocol/Webhooks"
import { useMutation, useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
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
import { Input } from "@envoyos/ui/input"
import { Schema } from "effect"
import { Atom } from "effect/reactivity"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { Entry } from "../../../lib/records.ts"
import { serviceApp } from "../../platform/model/serviceApp.ts"

/** @internal */
export function WebhookDialog({ current, close }: { current?: Entry; close: () => void }) {
  const { view, operator } = useScreen()
  const command = operator.command(current ? "rotateWebhook" : "addWebhook")
  const { result, submit } = useMutation(command)
  const { result: apps, refresh: refreshApps } = useQuery(
    operator.list({ ...view, page: "applications", id: "", before: "" })
  )
  const { result: accounts, refresh: refreshAccounts } = useQuery(
    operator.list({ ...view, page: "accounts", id: "", before: "" })
  )
  const [direction, setDirection] = useState("incoming")
  const [scope, setScope] = useState("")
  const [error, setError] = useState("")
  const incoming = direction === "incoming"
  const source = incoming ? accounts : apps
  const choices = incoming ?
    accounts._tag === "Success"
      ? accounts.value.filter((item) => item.state === "active").map((item) => ({
        id: String(item.id),
        name: String(item.label)
      }))
      : [] :
    apps._tag === "Success"
    ? apps.value.map(serviceApp).filter(({ installation }) => !installation || installation.status === "active")
    : []

  function dismiss() {
    command.registry.set(command.atom, Atom.Reset)
    close()
  }

  useSavedChange(
    result._tag === "Success" && !result.waiting,
    current ? "Signing key rotated" : "Webhook created",
    dismiss
  )

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !result.waiting) dismiss()
      }}
    >
      <DialogContent className="sm:w-[460px]" showClose={!result.waiting}>
        <DialogHeader>
          <DialogTitle>{current ? "Rotate signing key" : "Add webhook"}</DialogTitle>
          <DialogDescription>
            {current
              ? "Update the other endpoint to use the new signing key."
              : "Choose which events to receive or send."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            const key = String(form.get("key")).trim()
            if (!Schema.is(signingKey)(key)) return setError("Use a whsec_ key containing 32 base64-encoded bytes.")
            const row = current ?
              { id: current.id, key } :
              {
                key,
                direction,
                label: String(form.get("label")),
                events: String(form.get("events")).trim().split(/[,\s]+/),
                ...(incoming ? { connection: scope } : { app: scope, destination: String(form.get("destination")) })
              }
            setError("")
            submit({ key: crypto.randomUUID(), value: "", row })
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-3">
            {!current && (
              <>
                <label className="grid gap-1.5">
                  Name<Input name="label" required maxLength={80} />
                </label>
                <Choice
                  label="Direction"
                  options={["incoming", "outgoing"]}
                  value={direction}
                  change={(value) => {
                    setScope("")
                    setDirection(value)
                  }}
                />
                <Choice
                  label={incoming ? "Account" : "Application"}
                  options={choices}
                  loading={source._tag === "Initial"}
                  value={scope}
                  change={setScope}
                />
                {source._tag !== "Initial" && !choices.length && (
                  <div
                    className="flex min-h-8 flex-wrap items-center gap-2 text-xs text-fg-muted"
                    role={source._tag === "Failure" ? "alert" : "status"}
                  >
                    {source._tag === "Failure"
                      ? incoming ? "Couldn’t load accounts." : "Couldn’t load apps."
                      : incoming
                      ? "Connect an account to receive events."
                      : "Activate an app to send events."}
                    {source._tag === "Failure" && (
                      <Button type="button" size="sm" onClick={incoming ? refreshAccounts : refreshApps}>Retry</Button>
                    )}
                  </div>
                )}
                {!incoming && (
                  <label className="grid gap-1.5">
                    Destination<Input name="destination" type="url" placeholder="https://…" required />
                  </label>
                )}
                <label className="grid gap-1.5">
                  Events<Input name="events" required placeholder="issue.created, issue.updated" />
                </label>
              </>
            )}
            <label className="grid gap-1.5">
              Signing key<Input name="key" type="password" placeholder="whsec_…" autoComplete="new-password" required />
            </label>
            {error && <p role="alert" className="text-danger">{error}</p>}
            {result._tag === "Failure" && (
              <p role="alert">Couldn’t save the webhook. Check the details and try again.</p>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose disabled={result.waiting}>Cancel</DialogClose>
            <Button
              type="submit"
              loading={result.waiting}
              disabled={result.waiting || !current && !choices.some((item) => item.id === scope)}
            >
              {current ? "Rotate key" : "Create webhook"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
