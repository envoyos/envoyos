/**
 * Connect a provider without exposing an existing credential.
 * @stability unstable
 * @since 0.0.1
 */
import { tokenProvider } from "@envoyos/protocol/Integrations"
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
import { Input } from "@envoyos/ui/input"
import { Redacted } from "effect"
import { Atom } from "effect/reactivity"
import { useState } from "react"

import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { accessFailure } from "../../../lib/accessFailure.ts"
import type { Entry } from "../../../lib/records.ts"
import { Choice } from "./Choice.tsx"

import { accountProviders } from "../providerName.ts"

/** @internal */
export function AccountDialog({ current, close }: { current?: Entry; close: () => void }) {
  const { operator, view } = useScreen()
  const [provider, setProvider] = useState(String(current?.provider ?? "github"))
  const command = operator.command(
    provider === "google"
      ? "connectGoogle"
      : provider === "posthog"
      ? "connectPosthog"
      : provider === "workspace"
      ? "connectWorkspace"
      : "saveToken"
  )
  const { result, submit } = useMutation(command)
  const { result: catalog } = useQuery(operator.list({ ...view, page: "integrations", id: "", before: "" }))
  const operations = catalog._tag === "Success" ? catalog.value.filter((item) => item.provider === "google") : []
  const [error, setError] = useState("")

  function dismiss() {
    command.registry.set(command.atom, Atom.Reset)
    close()
  }

  useSavedChange(
    result._tag === "Success" && !result.waiting,
    provider === "google" && !operator.preview ? undefined : "Account saved",
    () => {
      if (provider === "google" && !operator.preview && result._tag === "Success" && typeof result.value === "string") {
        location.assign(result.value)
      }
      dismiss()
    }
  )

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !result.waiting) dismiss()
      }}
    >
      <DialogContent showClose={!result.waiting} className="sm:w-[480px]">
        <DialogHeader>
          <DialogTitle>{current ? "Rotate API key" : "Connect account"}</DialogTitle>
          <DialogDescription>
            {current
              ? "Replaces the credential used by this account. Review dependent grants after rotation."
              : "Connect a service, then grant individual operations in App access."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            const label = String(form.get("label") ?? "").trim()
            const operations = form.getAll("operations")
            if (provider === "google" && !operations.length) return setError("Select at least one Google operation.")
            const row = {
              label,
              provider,
              ...(current && { reconnect: current.id }),
              ...(provider === "posthog" && { origin: String(form.get("origin")) }),
              ...(provider === "google"
                ? { operations }
                : provider !== "workspace" && { key: Redacted.make(String(form.get("secret")).trim()) })
            }
            setError("")
            submit({ key: crypto.randomUUID(), value: "", row })
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-4">
            <Choice
              label="Provider"
              options={[...tokenProvider.literals, "google", "posthog", "workspace"].map((id) => ({
                id,
                name: accountProviders[id] ?? id
              }))}
              value={provider}
              disabled={!!current || result.waiting}
              change={(id) => {
                setProvider(id)
                setError("")
              }}
            />
            {provider !== "workspace" && (
              <label className="grid gap-1.5">
                Account name<Input
                  name="label"
                  maxLength={128}
                  defaultValue={String(current?.label ?? "")}
                  required
                  placeholder="Personal"
                />
              </label>
            )}
            {provider === "posthog" && (
              <label className="grid gap-1.5">
                PostHog origin<Input
                  name="origin"
                  type="url"
                  defaultValue={String(current?.origin ?? "https://us.posthog.com")}
                  required
                />
              </label>
            )}
            {provider === "google" ?
              (
                <fieldset className="grid max-h-56 gap-2 overflow-auto">
                  <legend className="mb-2">Requested operations</legend>
                  {operations.map((item) => (
                    <label key={String(item.name)} className="flex items-start gap-2 text-xs">
                      <Checkbox name="operations" value={String(item.name)} />
                      {String(item.description ?? item.name)}
                    </label>
                  ))}
                  {!operations.length && <p className="text-fg-muted">Google operations unavailable</p>}
                </fieldset>
              ) :
              provider !== "workspace" && (
                <label className="grid gap-1.5">
                  API key<Input
                    key={provider}
                    name="secret"
                    type="password"
                    autoComplete="new-password"
                    required
                    maxLength={2048}
                  />
                </label>
              )}
            {error && <p role="alert" className="text-danger">{error}</p>}
            {result._tag === "Failure" && (
              <p role="alert" className="text-danger">
                {accessFailure(result) ?? "Could not connect. Check account access and your owner session."}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose disabled={result.waiting}>Cancel</DialogClose>
            <Button type="submit" disabled={result.waiting}>
              {provider === "google" ? "Continue to Google" : current ? "Rotate key" : "Connect"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
