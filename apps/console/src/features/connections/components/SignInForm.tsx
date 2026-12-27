/**
 * Sign in to one service, or paste its key. An existing key never shows.
 * @stability unstable
 * @since 0.0.1
 */
import { currentPath, rememberReturn } from "@envoyos/client/ReturnPath"
import { OAuthProvider, type Requirement } from "@envoyos/protocol/Integrations"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Alert } from "@envoyos/ui/alert"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { DialogBody, DialogClose, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { type ReactNode, useMemo, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { providerLabel } from "../../../lib/providers.ts"
import {
  accountsAtom,
  connectPosthog,
  connectWorkspace,
  oauthConsent,
  registrationsAtom,
  saveToken
} from "../atoms/accounts.ts"
import { operationsAtom } from "../atoms/tools.ts"
import type { Account } from "../model/account.ts"
import { AccountFormValues, oauthAccountForm, posthogForm, tokenAccountForm } from "../model/accountForm.ts"
import { googleOperations, grantedOperations } from "../model/googleAccess.ts"
import { keyPages, type SignInMethod, signInMethod } from "../model/services.ts"
import { AccountMark } from "./AccountMark.tsx"
import { ActionList } from "./ActionList.tsx"
import { GoogleAccess } from "./GoogleAccess.tsx"

const none: ReadonlyArray<string> = []

function formSchema(
  method: SignInMethod | undefined,
  reconnect: string | undefined,
  required: ReadonlyArray<string>
): Schema.Codec<unknown, AccountFormValues> {
  if (method?.kind === "oauth") return oauthAccountForm(method.provider, { reconnect, required })
  if (method?.kind === "posthog") return posthogForm(reconnect)
  if (method?.kind === "token") return tokenAccountForm(method.provider, reconnect)

  return AccountFormValues
}

/**
 * Connect a new account of `provider`, or renew `current`. A `requirement` fixes what an app asked Google for.
 * `saved` receives the account once a key or the workspace is connected. A provider's sign-in page leaves Console and
 * returns to the accounts page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SignInForm({ provider, current, requirement, back, saved }: {
  provider: string
  current?: Account | undefined
  requirement?: typeof Requirement.Type | undefined
  back?: (() => void) | undefined
  saved: (account: string) => void
}) {
  const { href } = useScreen()
  const registrations = useAtomValue(registrationsAtom)
  const accounts = useAtomValue(accountsAtom)
  const catalog = useAtomValue(operationsAtom)
  const refreshCatalog = useAtomRefresh(operationsAtom)
  const consent = useWrite(oauthConsent)
  const token = useWrite(saveToken)
  const posthog = useWrite(connectPosthog)
  const workspace = useWrite(connectWorkspace)
  const [key, useKey] = useState(false)
  const [edited, edit] = useState(false)

  const name = providerLabel("account", provider)
  const configured: ReadonlyArray<string> = AsyncResult.isSuccess(registrations)
    ? registrations.value.filter((item) => !item.missing.length).map((item) => item.provider)
    : []
  const method = signInMethod(provider, configured, key)
  const oauth = method?.kind === "oauth"
  const optionalKey = provider !== "google" && OAuthProvider.literals.some((item) => item === provider) &&
    configured.includes(provider)
  const unready = provider === "google" && AsyncResult.isSuccess(registrations) && !configured.includes("google")
  const operations = AsyncResult.isSuccess(catalog)
    ? catalog.value.filter((item) => item.provider === "google")
    : []
  const required = provider === "google" ? requirement?.operations ?? none : none
  const write = { oauth: consent, token, posthog, workspace }[method?.kind ?? "token"]
  const others = AsyncResult.isSuccess(accounts)
    ? accounts.value.filter((item) => item.provider === provider).length
    : 0
  const granted = current ? grantedOperations(operations, current.scopes ?? []) : []
  // Read access to the three products most people mean by "my Google", until the owner chooses.
  const suggested = required.length ?
    required :
    granted.length ?
    granted :
    googleOperations(operations, ["gmail", "calendar", "drive"], "read")

  const schema = useMemo(() => formSchema(method, current?.id, required), [
    method?.kind,
    provider,
    current?.id,
    required
  ])
  const form = useForm({
    defaultValues: {
      label: current?.label ?? (others ? name + " " + (others + 1) : name),
      secret: "",
      origin: current?.origin || "https://us.posthog.com",
      operations: none
    } as AccountFormValues,
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) => {
      const finish = (exit: Exit.Exit<string, unknown>) => {
        if (Exit.isSuccess(exit)) saved(exit.value)
      }

      if (method?.kind === "posthog") {
        return posthog.submit(Schema.decodeSync(posthogForm(current?.id))(value)).then(finish)
      }
      if (method?.kind === "workspace") return workspace.submit().then(finish)
      if (method?.kind === "token") {
        return token.submit(Schema.decodeSync(tokenAccountForm(method.provider, current?.id))(value)).then(finish)
      }
      if (method?.kind === "oauth") {
        const payload = Schema.decodeSync(oauthAccountForm(method.provider, { reconnect: current?.id, required }))(
          value
        )

        return consent.submit(payload).then((exit) => {
          if (Exit.isFailure(exit) || !exit.value) return

          rememberReturn("provider", requirement ? currentPath() : undefined)
          location.assign(exit.value)
        })
      }
    }
  })
  // The catalogue may load after the form, so the suggestion fills in until the owner edits it.
  const suggest = provider === "google" && !edited && suggested.length > 0
  const text = (
    field: "label" | "secret" | "origin",
    label: ReactNode,
    props: { type?: string; maxLength?: number; autoComplete?: string }
  ) => (
    <form.Field name={field}>
      {(item) => {
        const error = fieldError(item.state.meta)

        return (
          <Field invalid={!!error}>
            <FieldLabel>{label}</FieldLabel>
            <Input
              {...props}
              value={item.state.value}
              onBlur={item.handleBlur}
              onChange={(event) => item.handleChange(event.currentTarget.value)}
            />
            {error && <FieldError role="alert">{error}</FieldError>}
          </Field>
        )
      }}
    </form.Field>
  )

  return (
    <form
      noValidate
      className="flex min-h-0 flex-col"
      onSubmit={(event) => {
        event.preventDefault()
        if (suggest) form.setFieldValue("operations", suggested)
        void form.handleSubmit()
      }}
    >
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2.5">
          <AccountMark provider={provider} large />
          {(current ? "Reconnect " : "Connect ") + (current?.label ?? name)}
        </DialogTitle>
      </DialogHeader>
      <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
        {unready && (
          <Alert
            tone="warning"
            action={
              <a className={buttonVariants({ variant: "secondary", size: "sm" })} href={href("services")}>Set up</a>
            }
          >
            Google sign-in needs a one-time setup first.
          </Alert>
        )}
        {provider === "google" && !unready && (
          operations.length
            ? (
              <form.Field name="operations">
                {(field) => (
                  <>
                    <GoogleAccess
                      operations={operations}
                      requirement={requirement}
                      value={suggest ? suggested : field.state.value}
                      change={(next) => {
                        edit(true)
                        field.handleChange([...next])
                      }}
                    />
                    {edited && fieldError(field.state.meta) && (
                      <p role="alert" className="text-xs font-medium text-danger-fg">Choose at least one.</p>
                    )}
                  </>
                )}
              </form.Field>
            )
            : AsyncResult.isFailure(catalog)
            ? (
              <Alert
                tone="danger"
                announce
                action={<Button type="button" size="sm" variant="secondary" onClick={refreshCatalog}>Try again</Button>}
              >
                Couldn’t load what Google offers.
              </Alert>
            )
            : (
              <div role="status" className="grid grid-cols-3 gap-1.5">
                <span className="sr-only">Loading Google permissions</span>
                {Array.from({ length: 9 }, (_, index) => (
                  <SkeletonBox key={index} width="100%" height={32} radius={8} />
                ))}
              </div>
            )
        )}
        {oauth && provider !== "google" && <p className="text-fg-muted">You sign in on {name} and come back here.</p>}
        {(method?.kind === "token" || method?.kind === "posthog") && (
          <div className="grid gap-1.5">
            {text("secret", "Key", { type: "password", autoComplete: "new-password", maxLength: 2048 })}
            {keyPages[provider] && (
              <a
                className="justify-self-start text-xs text-fg-muted underline underline-offset-2 hover:text-fg"
                href={keyPages[provider]}
                target="_blank"
                rel="noreferrer"
              >
                Create a key on {name}
              </a>
            )}
          </div>
        )}
        {provider === "workspace" && (
          <p className="text-fg-muted">Lets apps use the files and data you keep in EnvoyOS.</p>
        )}
        {provider !== "workspace" && !unready && (
          <Disclosure label="More options">
            {text("label", "Name", { maxLength: 128 })}
            {method?.kind === "posthog" && text("origin", "PostHog address", { type: "url" })}
            {provider === "google" && !requirement && operations.length > 0 && (
              <form.Field name="operations">
                {(field) => (
                  <ActionList
                    operations={operations}
                    names={operations.map((item) => item.name)}
                    value={suggest ? suggested : field.state.value}
                    change={(next) => {
                      edit(true)
                      field.handleChange([...next])
                    }}
                  />
                )}
              </form.Field>
            )}
            {optionalKey && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="justify-self-start"
                onClick={() => useKey(!key)}
              >
                {key ? "Sign in on " + name + " instead" : "Use a key instead"}
              </Button>
            )}
          </Disclosure>
        )}
        {write.message() && <p role="alert" className="text-danger-fg">{write.message()}</p>}
      </DialogBody>
      <DialogFooter>
        {back
          ? <Button type="button" variant="secondary" disabled={write.pending} onClick={back}>Back</Button>
          : <DialogClose size="md" disabled={write.pending}>Cancel</DialogClose>}
        <Button
          type="submit"
          loading={write.pending}
          disabled={write.pending || !method || unready || provider === "google" && !operations.length}
        >
          {oauth ? "Continue to " + name : current ? "Save key" : "Connect"}
        </Button>
      </DialogFooter>
    </form>
  )
}
