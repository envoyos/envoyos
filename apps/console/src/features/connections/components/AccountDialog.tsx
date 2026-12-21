/**
 * Connect a provider without exposing an existing credential.
 * @stability unstable
 * @since 0.0.1
 */
import type { Requirement } from "@envoyos/protocol/Integrations"
import { oauthProvider, tokenProvider } from "@envoyos/protocol/Integrations"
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
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Redacted } from "effect"
import { Atom } from "effect/reactivity"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import type { Entry } from "../../../lib/records.ts"

import { useAtomValue } from "@envoyos/react/Runtime"
import { registrations } from "../atoms/connections.ts"
import { rememberSetup } from "../model/setupReturn.ts"
import { accountProviders } from "../providerName.ts"
import { AccountMark } from "./AccountMark.tsx"
import { OpenApiDialog } from "./OpenApiDialog.tsx"

/** @internal */
export function AccountDialog(props: Parameters<typeof ProviderDialog>[0]) {
  const { operator } = useScreen()
  const result = useAtomValue(operator.toolPreview?.registrations ?? registrations)
  return (
    <ProviderDialog
      {...props}
      configured={result._tag === "Success"
        ? result.value.filter((item) => !item.missing.length).map((item) => item.provider)
        : []}
    />
  )
}
function ProviderDialog(
  { current, close, requirement, grantImported, configured = [] }: {
    grantImported?: (account: string) => void
    configured?: ReadonlyArray<string>
    requirement?: typeof Requirement.Type
    current?: Entry
    close: () => void
  }
) {
  const { operator, view } = useScreen()
  const [provider, setProvider] = useState(String(requirement?.provider ?? current?.provider ?? "github"))
  const [manual, setManual] = useState(false)
  const supports = oauthProvider.literals.some((item) => item === provider) && configured.includes(provider)
  const oauth = provider === "google" || supports && !manual
  const command = operator.command(
    oauth
      ? "connectGoogle"
      : provider === "posthog"
      ? "connectPosthog"
      : provider === "workspace"
      ? "connectWorkspace"
      : "saveToken"
  )
  const { result, submit } = useMutation(command)
  const { result: catalog, refresh } = useQuery(operator.list({ ...view, page: "integrations", id: "", before: "" }))
  const operations = catalog._tag === "Success"
    ? catalog.value.filter((item) =>
      item.provider === "google" &&
      (!requirement || requirement.operations.includes(String(item.name)) ||
        requirement.optionalOperations?.includes(String(item.name)))
    )
    : []
  const [error, setError] = useState("")

  function dismiss() {
    command.registry.set(command.atom, Atom.Reset)
    close()
  }

  useSavedChange(
    result._tag === "Success" && !result.waiting,
    oauth && !operator.preview ? undefined : "Account saved",
    () => {
      if (oauth && !operator.preview && result._tag === "Success" && typeof result.value === "string") {
        rememberSetup("provider", requirement ? location.pathname + location.hash : "")
        location.assign(result.value)
      }
      dismiss()
    }
  )

  if (provider === "openapi") {
    return <OpenApiDialog close={dismiss} {...grantImported && { grantImported }} {...requirement && { requirement }} />
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !result.waiting) dismiss()
      }}
    >
      <DialogContent showClose={!result.waiting} className="sm:w-[480px]">
        <DialogHeader>
          <DialogTitle>{current ? oauth ? "Reconnect account" : "Rotate API key" : "Connect account"}</DialogTitle>
          <DialogDescription>
            {current
              ? oauth
                ? "Sign in to the same account, then review app access."
                : "This key replaces the current one. Check app access after saving."
              : "Connect a service, then choose what each app can do in App access."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            const label = String(form.get("label") ?? "").trim()
            const operations = [
              ...new Set([
                ...(provider === "google" ? requirement?.operations ?? [] : []),
                ...form.getAll("operations")
              ])
            ]
            if (provider === "google" && !operations.length) return setError("Select at least one Google operation.")
            const row = {
              label,
              provider,
              ...(current && { reconnect: current.id }),
              ...(provider === "posthog" && !oauth && { origin: String(form.get("origin")) }),
              ...(oauth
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
              options={[...tokenProvider.literals, "google", "posthog", "workspace", "openapi"].map((id) => ({
                id,
                name: accountProviders[id] ?? id,
                icon: <AccountMark provider={id} />
              }))}
              value={provider}
              disabled={!!requirement || !!current || result.waiting}
              change={(id) => {
                setManual(false)
                setProvider(id)
                setError("")
              }}
            />
            {supports && provider !== "google" && (
              <Choice
                label="Sign in with"
                options={["OAuth", "API key"]}
                value={manual ? "API key" : "OAuth"}
                change={(id) => setManual(id === "API key")}
              />
            )}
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
            {provider === "posthog" && !oauth && (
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
                <fieldset className="grid min-w-0 max-h-56 gap-2 overflow-auto overscroll-contain">
                  <legend className="mb-2">Requested operations</legend>
                  {operations.map((item) => (
                    <label key={String(item.name)} className="flex items-start gap-2 text-xs">
                      <Checkbox
                        disabled={!!requirement?.operations.includes(String(item.name))}
                        defaultChecked={!!requirement?.operations.includes(String(item.name))}
                        name="operations"
                        value={String(item.name)}
                      />
                      {String(item.description ?? item.name)}
                    </label>
                  ))}
                  {catalog._tag === "Initial" ?
                    (
                      <div role="status" className="grid gap-2">
                        <span className="sr-only">Loading Google permissions</span>
                        {[60, 75, 52, 66, 70, 55, 82, 67].map((width) => (
                          <div key={width} className="flex items-center gap-2">
                            <SkeletonBox height={16} width={16} radius={4} />
                            <SkeletonBox height={12} width={width + "%"} />
                          </div>
                        ))}
                      </div>
                    ) :
                    !operations.length && (
                      <div
                        className="flex min-h-8 flex-wrap items-center gap-2 text-xs text-fg-muted"
                        role={catalog._tag === "Failure" ? "alert" : "status"}
                      >
                        No Google permissions available.
                        {catalog._tag === "Failure" && <Button type="button" size="sm" onClick={refresh}>Retry</Button>}
                      </div>
                    )}
                </fieldset>
              ) :
              !oauth && provider !== "workspace" && (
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
                {failureMessage(result) ?? "Couldn’t connect this account. Check your credentials and try again."}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose disabled={result.waiting}>Cancel</DialogClose>
            <Button
              type="submit"
              loading={result.waiting}
              disabled={result.waiting || provider === "google" && !operations.length}
            >
              {oauth ? "Continue to " + accountProviders[provider] : current ? "Rotate key" : "Connect"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
