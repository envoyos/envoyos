/**
 * Review where a client will sign in, which operations it needs and where it will return.
 * @stability unstable
 * @since 0.0.1
 */
import { currentPath, rememberReturn } from "@envoyos/client/ReturnPath"
import type { ImportApi, Route } from "@envoyos/protocol/OpenApi"
import { ApiSignIn as SignInRequest, Discovery, type ProviderSetup } from "@envoyos/protocol/OpenApiOAuth"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { DialogBody, DialogFooter } from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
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
  { id: "none", name: "Public client (PKCE)" },
  { id: "client_secret_basic", name: "Client secret in header" },
  { id: "client_secret_post", name: "Client secret in form" }
]

/**
 * Start OAuth sign-in for an imported API and leave for the provider.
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
    signIn: (input: unknown, reviewed?: string) => {
      const signIn = decodeSignIn(input)

      setInvalid(Option.isNone(signIn))
      if (Option.isNone(signIn)) return

      void write.submit({ signIn: signIn.value, reviewed }).then((exit) => {
        if (Exit.isFailure(exit)) return

        rememberReturn("provider", setup ? currentPath() : undefined)
        location.assign(exit.value.url)
      })
    }
  }
}

/**
 * Review the provider's OAuth endpoints, choose a client and permissions, then sign in.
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
      <DialogBody className="grid grid-cols-1 gap-4">
        <div className="rounded-xl border border-hairline bg-panel p-3 wrap-anywhere">
          <strong>{source.label}</strong>
          <p className="mt-1 text-xs text-fg-muted">
            {origin} / {routes.length} {routes.length === 1 ? "operation" : "operations"}
          </p>
        </div>
        {!review ?
          (
            <div className="grid gap-3">
              <Choice
                label="OAuth endpoints"
                value={manual ? "manual" : "discover"}
                options={[
                  { id: "discover", name: "Discover automatically" },
                  { id: "manual", name: "Review or enter URLs" }
                ]}
                change={(value) => setManual(value === "manual")}
              />
              {input("issuer", "Issuer URL (optional)", { placeholder: origin })}
              {manual && (
                <>
                  {input("authorization", "Authorization URL", {}, "Enter the authorization URL.")}
                  {input("token", "Token URL", {}, "Enter the token URL.")}
                  {input("revocation", "Revocation URL (optional)", {})}
                </>
              )}
              {(invalid || discover.message() !== undefined) && (
                <p role="alert" className="text-danger">
                  Couldn’t verify these settings. Check the issuer or enter the provider’s HTTPS endpoints.
                </p>
              )}
            </div>
          ) :
          (
            <>
              <dl className="grid gap-2 text-xs wrap-anywhere">
                {[
                  ["Issuer", review.issuer],
                  ["Sign in", review.authorization],
                  ["Token exchange", review.token],
                  ["Registration", review.registration],
                  ["Revocation", review.revocation]
                ].map(([label, url]) =>
                  url && (
                    <div className="grid gap-1 sm:grid-cols-[7rem_1fr]" key={label}>
                      <dt className="text-fg-muted">{label}</dt>
                      <dd>{url}</dd>
                    </div>
                  )
                )}
              </dl>
              <Choice
                label="OAuth client"
                options={[
                  ...review.saved ? [{ id: "saved", name: "Use configured client" }] : [],
                  ...review.metadata ? [{ id: "metadata", name: "Use client metadata document" }] : [],
                  ...review.registration ? [{ id: "register", name: "Register automatically" }] : [],
                  { id: "manual", name: "Enter client credentials" }
                ]}
                value={mode}
                change={setMode}
              />
              {mode === "manual" && (
                <>
                  <label className="grid gap-1.5">
                    Redirect URI<Input
                      readOnly
                      value={review.callback}
                      onFocus={(event) => event.currentTarget.select()}
                    />
                  </label>
                  <p className="text-xs text-fg-muted">
                    Register this redirect URI with your provider. EnvoyOS saves the client for future sign-ins.
                  </p>
                  {input("clientId", "Client ID", { autoComplete: "off", maxLength: 2048 }, "Enter the client ID.")}
                </>
              )}
              {(mode === "manual" || mode === "register") && (
                <Choice label="Client authentication" options={methods} value={method} change={setMethod} />
              )}
              {mode === "manual" && method !== "none" && (
                input("clientSecret", "Client secret", {
                  type: "password",
                  autoComplete: "new-password",
                  maxLength: 2048
                }, "Enter the client secret.")
              )}
              <section className="grid gap-2">
                <strong>Permissions</strong>
                <div className="grid max-h-44 gap-2 overflow-auto">
                  {[...required, ...available].map((scope) => (
                    <label key={scope} className="flex items-center gap-2 wrap-anywhere">
                      <Checkbox
                        disabled={required.includes(scope)}
                        checked={required.includes(scope) || extra.includes(scope)}
                        onCheckedChange={(checked) =>
                          setExtra(checked === true ? [...extra, scope] : extra.filter((item) => item !== scope))}
                      />
                      {scope}
                      {required.includes(scope) && <span className="ml-auto text-xs text-fg-muted">Required</span>}
                    </label>
                  ))}
                </div>
                {input("scopes", "Additional scopes", { placeholder: "Separate with spaces" })}
                <p className="text-xs text-fg-muted">
                  EnvoyOS renews access when the provider issues a refresh token. Some providers require offline_access.
                </p>
              </section>
              {failed && (
                <p role="alert" className="text-danger">
                  Couldn’t start sign-in. Check the client, scopes and permissions, or review the endpoints again.
                </p>
              )}
            </>
          )}
      </DialogBody>
      <DialogFooter>
        <Button type="button" disabled={loading} onClick={() => review ? setReview(undefined) : back()}>Back</Button>
        <Button type="submit" disabled={loading} loading={loading}>
          {review ? "Continue to sign in" : "Check OAuth settings"}
        </Button>
      </DialogFooter>
    </form>
  )
}
