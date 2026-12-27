/**
 * Sign in to an imported API on its own page. Most APIs describe their sign-in, so the owner rarely enters anything.
 * @stability unstable
 * @since 0.0.1
 */
import { currentPath, rememberReturn } from "@envoyos/client/ReturnPath"
import type { ImportApi, Route } from "@envoyos/protocol/OpenApi"
import { ApiSignIn as SignInRequest, Discovery, type ProviderSetup } from "@envoyos/protocol/OpenApiOAuth"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { Disclosure } from "@envoyos/ui/collapsible"
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { Switch } from "@envoyos/ui/switch"
import { useForm } from "@tanstack/react-form"
import { Exit, Option, Redacted, Schema } from "effect"
import { type ComponentProps, useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useWrite } from "../../../hooks/useWrite.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { authorizeApi, discoverApi } from "../atoms/accounts.ts"

const decodeSignIn = Schema.decodeUnknownOption(SignInRequest)

const decodeDiscovery = Schema.decodeUnknownOption(Discovery)

type Setup = typeof ProviderSetup.Type

type Source = typeof ImportApi.Type

const filled = (missing: string) => Schema.String.check(Schema.makeFilter((text) => text.trim() !== "" || missing))

const methods = [
  { id: "none", name: "No secret" },
  { id: "client_secret_basic", name: "Secret in the header" },
  { id: "client_secret_post", name: "Secret in the form" }
]

/**
 * Start OAuth sign-in for an imported API and leave for the provider. `refused` runs when it could not start, for a
 * caller with no place to show `failed`.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useApiSignIn(setup = false) {
  const write = useWrite(authorizeApi)
  const [invalid, setInvalid] = useState(false)

  return {
    waiting: write.pending,
    failed: invalid || write.message() !== undefined,
    signIn: (input: unknown, reviewed?: string, refused?: () => void) => {
      const signIn = decodeSignIn(input)

      setInvalid(Option.isNone(signIn))
      if (Option.isNone(signIn)) return refused?.()

      void write.submit({ signIn: signIn.value, reviewed }).then((exit) => {
        if (Exit.isFailure(exit)) return refused?.()

        rememberReturn("provider", setup ? currentPath() : undefined)
        location.assign(exit.value.url)
      })
    }
  }
}

/**
 * Check how the API signs people in, choose what to ask for, then leave for its page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApiSignIn({ source, routes, back, setup }: {
  source: Source
  routes: ReadonlyArray<Route>
  back: () => void
  setup: boolean
}) {
  const discover = useWrite(discoverApi)
  const { signIn, waiting, failed } = useApiSignIn(setup)
  const [manual, setManual] = useState(false)
  const [review, setReview] = useState<Setup>()
  const [request, setRequest] = useState<typeof Discovery.Type>()
  const [invalid, setInvalid] = useState(false)
  const [mode, setMode] = useState("")
  const [method, setMethod] = useState("none")
  const [extra, setExtra] = useState<Array<string>>([])

  const origin = new URL(source.server).origin
  const scheme = routes.find((route) => route.oauth)?.oauth
  const required = [...new Set(routes.flatMap((route) => route.oauth?.required ?? []))]
  const available = [...new Set([...(scheme?.scopes ?? []), ...review?.scopes ?? []])].filter((scope) =>
    !required.includes(scope)
  )
  const loading = waiting || discover.pending

  const form = useForm({
    defaultValues: {
      issuer: scheme?.issuer ?? "",
      authorization: scheme?.authorization ?? "",
      token: scheme?.token ?? "",
      revocation: "",
      clientId: "",
      clientSecret: "",
      scopes: ""
    },
    onSubmit: ({ value }) => {
      const field = (key: keyof typeof value) => value[key].trim()

      if (!review) {
        const endpoints = decodeDiscovery({
          origin,
          issuer: field("issuer"),
          authorization: manual ? field("authorization") : "",
          token: manual ? field("token") : "",
          revocation: manual ? field("revocation") : ""
        })

        setInvalid(Option.isNone(endpoints))
        if (Option.isNone(endpoints)) return

        setRequest(endpoints.value)

        return discover.submit(endpoints.value).then((exit) => {
          if (Exit.isFailure(exit)) return

          const config = exit.value

          setReview(config)
          setMode(config.saved ? "saved" : config.metadata ? "metadata" : config.registration ? "register" : "manual")
          setMethod(methods.find((candidate) => config.methods.includes(candidate.id))?.id ?? "none")
          setExtra([])
        })
      }

      signIn({
        source,
        discovery: request,
        callback: review.callback,
        mode,
        method: mode === "metadata" ? "none" : method,
        scopes: [...new Set([...required, ...extra, ...field("scopes").split(/\s+/).filter(Boolean)])],
        ...mode === "manual" &&
          {
            clientId: field("clientId"),
            ...method !== "none" && { clientSecret: Redacted.make(field("clientSecret")) }
          }
      }, review.authorization)
    }
  })

  // `missing` is the error a required field shows when it is left empty.
  const input = (
    name: keyof typeof form.state.values,
    label: string,
    props: Omit<ComponentProps<typeof Input>, "name" | "required">,
    missing?: string
  ) => (
    <form.Field
      name={name}
      validators={missing === undefined ? {} : { onChange: Schema.toStandardSchemaV1(filled(missing)) }}
    >
      {(field) => {
        const error = fieldError(field.state.meta)

        return (
          <Field invalid={!!error}>
            <FieldLabel>{label}</FieldLabel>
            <Input
              {...props}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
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
        void form.handleSubmit()
      }}
    >
      <DialogHeader>
        <DialogTitle>Sign in to {source.label}</DialogTitle>
        <DialogDescription>{review ? new URL(review.authorization).host : origin}</DialogDescription>
      </DialogHeader>
      <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
        {!review ?
          (
            <>
              <p className="text-fg-muted">EnvoyOS first checks how this API signs people in.</p>
              <Disclosure label="More options">
                {input("issuer", "Sign-in server", { placeholder: origin })}
                <label className="flex min-h-8 cursor-pointer items-center justify-between gap-3">
                  Enter the addresses myself
                  <Switch checked={manual} onCheckedChange={setManual} />
                </label>
                {manual && (
                  <>
                    {input("authorization", "Sign-in address", {}, "Enter the sign-in address.")}
                    {input("token", "Token address", {}, "Enter the token address.")}
                    {input("revocation", "Sign-out address", { placeholder: "Optional" })}
                  </>
                )}
              </Disclosure>
              {(invalid || discover.message() !== undefined) && (
                <p role="alert" className="text-danger-fg">
                  This sign-in couldn’t be checked. Enter the API’s own HTTPS addresses under More options.
                </p>
              )}
            </>
          ) :
          (
            <>
              <fieldset className="grid min-w-0 gap-1.5">
                <legend className="mb-1.5">What to ask for</legend>
                <div className="grid max-h-40 overflow-auto overscroll-contain rounded-lg border border-hairline p-1">
                  {[...required, ...available].map((scope) => (
                    <label
                      key={scope}
                      className="flex min-h-8 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1 hover:bg-hover"
                    >
                      <Checkbox
                        disabled={required.includes(scope)}
                        checked={required.includes(scope) || extra.includes(scope)}
                        onCheckedChange={(checked) =>
                          setExtra(checked === true ? [...extra, scope] : extra.filter((item) => item !== scope))}
                      />
                      <span className="min-w-0 flex-1 wrap-anywhere">{scope}</span>
                      {required.includes(scope) && <span className="text-xs text-fg-muted">Needed</span>}
                      {scope === "offline_access" && <span className="text-xs text-fg-muted">Stay signed in</span>}
                    </label>
                  ))}
                </div>
              </fieldset>
              {mode === "manual" && (
                <>
                  <Field>
                    <FieldLabel>Give this address to the API</FieldLabel>
                    <Input readOnly value={review.callback} onFocus={(event) => event.currentTarget.select()} />
                  </Field>
                  {input("clientId", "Client ID", { autoComplete: "off", maxLength: 2048 }, "Enter the client ID.")}
                  {method !== "none" && input("clientSecret", "Client secret", {
                    type: "password",
                    autoComplete: "new-password",
                    maxLength: 2048
                  }, "Enter the client secret.")}
                </>
              )}
              <Disclosure label="More options">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Choice
                    label="Client"
                    options={[
                      ...review.saved ? [{ id: "saved", name: "The saved one" }] : [],
                      ...review.metadata ? [{ id: "metadata", name: "Automatic" }] : [],
                      ...review.registration ? [{ id: "register", name: "Register a new one" }] : [],
                      { id: "manual", name: "Enter my own" }
                    ]}
                    value={mode}
                    change={setMode}
                  />
                  {(mode === "manual" || mode === "register") && (
                    <Choice label="Client secret" options={methods} value={method} change={setMethod} />
                  )}
                </div>
                {input("scopes", "Also ask for", { placeholder: "Scopes, separated by spaces" })}
                <dl className="grid gap-1.5 text-xs wrap-anywhere">
                  {[
                    ["Server", review.issuer],
                    ["Sign in", review.authorization],
                    ["Tokens", review.token],
                    ["Client", review.registration],
                    ["Sign out", review.revocation]
                  ].map(([label, url]) =>
                    url && (
                      <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2" key={label}>
                        <dt className="text-fg-muted">{label}</dt>
                        <dd>{url}</dd>
                      </div>
                    )
                  )}
                </dl>
              </Disclosure>
              {failed && (
                <p role="alert" className="text-danger-fg">
                  Sign-in couldn’t start. Check the client and what you ask for.
                </p>
              )}
            </>
          )}
      </DialogBody>
      <DialogFooter>
        <Button
          type="button"
          variant="secondary"
          disabled={loading}
          onClick={() => review ? setReview(undefined) : back()}
        >
          Back
        </Button>
        <Button type="submit" disabled={loading} loading={loading}>
          {review ? "Continue to " + source.label : "Continue"}
        </Button>
      </DialogFooter>
    </form>
  )
}
