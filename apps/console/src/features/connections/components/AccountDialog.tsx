/**
 * Connect a provider without exposing an existing credential.
 * @stability unstable
 * @since 0.0.1
 */
import type { Requirement } from "@envoyos/protocol/Integrations"
import { oauthProvider, tokenProvider } from "@envoyos/protocol/Integrations"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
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
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { type ComponentProps, useMemo, useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { connectPosthog, connectWorkspace, oauthConsent, registrationsAtom, saveToken } from "../atoms/accounts.ts"
import { operationsAtom } from "../atoms/tools.ts"
import type { Account } from "../model/account.ts"
import { AccountFormValues, oauthAccountForm, posthogForm, tokenAccountForm } from "../model/accountForm.ts"
import { providerLabel } from "../model/accountProviders.ts"
import { rememberSetup } from "../model/setupReturn.ts"
import { AccountMark } from "./AccountMark.tsx"
import { OpenApiDialog } from "./OpenApiDialog.tsx"

type Method =
  | { readonly kind: "oauth"; readonly provider: typeof oauthProvider.Type }
  | { readonly kind: "token"; readonly provider: typeof tokenProvider.Type }
  | { readonly kind: "posthog" }
  | { readonly kind: "workspace" }

function signInMethod(provider: string, configured: ReadonlyArray<string>, manual: boolean): Method | undefined {
  const oauth = oauthProvider.literals.find((item) => item === provider)
  if (oauth === "google" || oauth && configured.includes(oauth) && !manual) return { kind: "oauth", provider: oauth }
  if (provider === "posthog") return { kind: "posthog" }
  if (provider === "workspace") return { kind: "workspace" }

  const token = tokenProvider.literals.find((item) => item === provider)

  return token && { kind: "token", provider: token }
}

const none: ReadonlyArray<string> = []

function formSchema(
  method: Method | undefined,
  reconnect: string | undefined,
  required: ReadonlyArray<string>
): Schema.Codec<unknown, AccountFormValues> {
  if (method?.kind === "oauth") return oauthAccountForm(method.provider, { reconnect, required })
  if (method?.kind === "posthog") return posthogForm(reconnect)
  if (method?.kind === "token") return tokenAccountForm(method.provider, reconnect)

  return AccountFormValues
}

/**
 * Connect a new account, or rotate the key or redo the consent of `current`. A `requirement` fixes the provider and
 * the operations an app setup asked for.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccountDialog(props: Omit<ComponentProps<typeof ProviderDialog>, "configured">) {
  const { operator } = useScreen()
  const result = useAtomValue(operator.toolPreview?.registrations ?? registrationsAtom)
  const configured = AsyncResult.isSuccess(result)
    ? result.value.filter((item) => !item.missing.length).map((item) => item.provider)
    : []

  return <ProviderDialog {...props} configured={configured} />
}

function ProviderDialog(
  { current, close, requirement, grantImported, configured }: {
    grantImported?: (account: string) => void
    configured: ReadonlyArray<string>
    requirement?: typeof Requirement.Type
    current?: Account
    close: () => void
  }
) {
  const { operator, notify } = useScreen()
  const [provider, setProvider] = useState(requirement?.provider ?? current?.provider ?? "github")
  const [manual, setManual] = useState(false)
  const method = signInMethod(provider, configured, manual)
  const consent = useWrite(oauthConsent)
  const token = useWrite(saveToken)
  const hog = useWrite(connectPosthog)
  const workspace = useWrite(connectWorkspace)
  const write = method?.kind === "oauth"
    ? consent
    : method?.kind === "posthog"
    ? hog
    : method?.kind === "workspace"
    ? workspace
    : token
  const catalog = useAtomValue(operationsAtom)
  const refreshCatalog = useAtomRefresh(operationsAtom)
  const operations = AsyncResult.isSuccess(catalog)
    ? catalog.value.filter((item) =>
      item.provider === "google" &&
      (!requirement || requirement.operations.includes(item.name) ||
        requirement.optionalOperations?.includes(item.name))
    )
    : []
  const required = provider === "google" ? requirement?.operations ?? none : none
  const schema = useMemo(() => formSchema(method, current?.id, required), [
    method?.kind,
    provider,
    current?.id,
    required
  ])

  function saved() {
    notify("Account saved")
    close()
  }

  const defaultValues: AccountFormValues = {
    label: current?.label ?? "",
    secret: "",
    origin: current?.origin ?? "https://us.posthog.com",
    operations: required
  }
  const form = useForm({
    defaultValues,
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) => {
      if (method?.kind === "oauth") {
        return consent.submit(
          Schema.decodeSync(oauthAccountForm(method.provider, { reconnect: current?.id, required }))(
            value
          )
        ).then((exit) => {
          if (Exit.isFailure(exit)) return
          if (!exit.value || operator.preview) return saved()

          rememberSetup("provider", requirement ? location.pathname + location.hash : "")
          location.assign(exit.value)
        })
      }

      const done = (exit: Exit.Exit<void, unknown>) => Exit.isSuccess(exit) && saved()

      if (method?.kind === "posthog") return hog.submit(Schema.decodeSync(posthogForm(current?.id))(value)).then(done)
      if (method?.kind === "workspace") return workspace.submit().then(done)
      if (method?.kind === "token") {
        return token.submit(Schema.decodeSync(tokenAccountForm(method.provider, current?.id))(value)).then(done)
      }
    }
  })

  if (provider === "openapi") {
    return <OpenApiDialog close={close} {...grantImported && { grantImported }} {...requirement && { requirement }} />
  }

  const oauth = method?.kind === "oauth"
  const supports = oauthProvider.literals.some((item) => item === provider) && configured.includes(provider)

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !write.pending) close()
      }}
    >
      <DialogContent showClose={!write.pending} className="sm:w-[480px]">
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
            void form.handleSubmit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-4">
            <Choice
              label="Provider"
              options={[...tokenProvider.literals, "google", "posthog", "workspace", "openapi"].map((id) => ({
                id,
                name: providerLabel(id),
                icon: <AccountMark provider={id} />
              }))}
              value={provider}
              disabled={!!requirement || !!current || write.pending}
              change={(id) => {
                setManual(false)
                setProvider(id)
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
              <form.Field name="label">
                {(field) => (
                  <Field invalid={!!fieldError(field.state.meta)}>
                    <FieldLabel>Account name</FieldLabel>
                    <Input
                      maxLength={128}
                      placeholder="Personal"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.currentTarget.value)}
                    />
                    {fieldError(field.state.meta) && (
                      <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                    )}
                  </Field>
                )}
              </form.Field>
            )}
            {method?.kind === "posthog" && (
              <form.Field name="origin">
                {(field) => (
                  <Field invalid={!!fieldError(field.state.meta)}>
                    <FieldLabel>PostHog origin</FieldLabel>
                    <Input
                      type="url"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.currentTarget.value)}
                    />
                    {fieldError(field.state.meta) && (
                      <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                    )}
                  </Field>
                )}
              </form.Field>
            )}
            {provider === "google" ?
              (
                <form.Field name="operations">
                  {(field) => (
                    <fieldset className="grid min-w-0 max-h-56 gap-2 overflow-auto overscroll-contain">
                      <legend className="mb-2">Requested operations</legend>
                      {operations.map((item) => (
                        <label key={item.name} className="flex items-start gap-2 text-xs">
                          <Checkbox
                            disabled={required.includes(item.name)}
                            checked={field.state.value.includes(item.name)}
                            onCheckedChange={(checked) =>
                              field.handleChange(
                                checked
                                  ? [...field.state.value, item.name]
                                  : field.state.value.filter((name) => name !== item.name)
                              )}
                          />
                          {item.description || item.name}
                        </label>
                      ))}
                      {AsyncResult.isInitial(catalog) ?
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
                            role={AsyncResult.isFailure(catalog) ? "alert" : "status"}
                          >
                            No Google permissions available.
                            {AsyncResult.isFailure(catalog) && (
                              <Button type="button" size="sm" onClick={refreshCatalog}>Retry</Button>
                            )}
                          </div>
                        )}
                      {fieldError(field.state.meta) && (
                        <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                      )}
                    </fieldset>
                  )}
                </form.Field>
              ) :
              (method?.kind === "token" || method?.kind === "posthog") && (
                <form.Field name="secret">
                  {(field) => (
                    <Field invalid={!!fieldError(field.state.meta)}>
                      <FieldLabel>API key</FieldLabel>
                      <Input
                        key={provider}
                        type="password"
                        autoComplete="new-password"
                        maxLength={2048}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(event) => field.handleChange(event.currentTarget.value)}
                      />
                      {fieldError(field.state.meta) && (
                        <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                      )}
                    </Field>
                  )}
                </form.Field>
              )}
            {write.result._tag === "Failure" && (
              <p role="alert" className="text-danger">
                {failureMessage(write.result) ?? "Couldn’t connect this account. Check your credentials and try again."}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose disabled={write.pending}>Cancel</DialogClose>
            <Button
              type="submit"
              loading={write.pending}
              disabled={write.pending || !method || provider === "google" && !operations.length}
            >
              {oauth ? "Continue to " + providerLabel(provider) : current ? "Rotate key" : "Connect"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
