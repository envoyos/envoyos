/**
 * Review where a client will sign in, which operations it needs and where it will return.
 * @stability unstable
 * @since 0.0.1
 */
import type { importApi, Route } from "@envoyos/protocol/OpenApi"
import { apiSignIn, discovery, type providerSetup } from "@envoyos/protocol/OpenApiOAuth"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { DialogBody, DialogFooter } from "@envoyos/ui/dialog"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Exit, Option, Redacted, Schema } from "effect"
import { type ComponentProps, useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { authorizeApi, discoverApi } from "../atoms/accounts.ts"
import { rememberSetup } from "../model/setupReturn.ts"

const decodeSignIn = Schema.decodeUnknownOption(apiSignIn)

const decodeDiscovery = Schema.decodeUnknownOption(discovery)

type Setup = typeof providerSetup.Type

type Source = typeof importApi.Type

const methods = [
  { id: "none", name: "Public client (PKCE)" },
  { id: "client_secret_basic", name: "Client secret in header" },
  { id: "client_secret_post", name: "Client secret in form" }
]

/**
 * Start OAuth sign-in for an imported API and leave for the provider. `done` runs with the account when preview
 * signs in at once.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useApiSignIn(done: (id: string) => void, setup = false) {
  const { operator } = useScreen()
  const write = useWrite(authorizeApi)
  const [invalid, setInvalid] = useState(false)

  return {
    waiting: write.pending,
    failed: invalid || write.failure !== undefined,
    signIn: (input: unknown, reviewed?: string) => {
      const signIn = decodeSignIn(input)

      setInvalid(Option.isNone(signIn))
      if (Option.isNone(signIn)) return

      void write.submit({ signIn: signIn.value, reviewed }).then((exit) => {
        if (Exit.isFailure(exit)) return

        if ("url" in exit.value && !operator.preview) {
          rememberSetup("provider", setup ? location.pathname + location.hash : "")
          location.assign(exit.value.url)
        } else if ("id" in exit.value) done(exit.value.id)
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
export function ApiSignIn({ source, routes, back, done, setup }: {
  source: Source
  routes: ReadonlyArray<Route>
  back: () => void
  done: (id: string) => void
  setup: boolean
}) {
  const { operator } = useScreen()
  const discover = useWrite(discoverApi)
  const { signIn, waiting, failed } = useApiSignIn(done, setup)
  const [manual, setManual] = useState(false)
  const [review, setReview] = useState<Setup>()
  const [request, setRequest] = useState<typeof discovery.Type>()
  const [invalid, setInvalid] = useState(false)
  const [mode, setMode] = useState("")
  const [method, setMethod] = useState("none")
  const [extra, setExtra] = useState<Array<string>>([])
  const origin = new URL(source.server).origin
  const scheme = routes.find((r) => r.oauth)?.oauth
  const required = [...new Set(routes.flatMap((r) => r.oauth?.required ?? []))]
  const available = [...new Set([...(scheme?.scopes ?? []), ...review?.scopes ?? []])].filter((s) =>
    !required.includes(s)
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
          setMethod(methods.find((m) => config.methods.includes(m.id))?.id ?? "none")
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

  const input = (name: keyof typeof form.state.values, props: Omit<ComponentProps<typeof Input>, "name">) => (
    <form.Field name={name}>
      {(field) => (
        <Input
          {...props}
          value={field.state.value}
          onBlur={field.handleBlur}
          onChange={(event) => field.handleChange(event.currentTarget.value)}
        />
      )}
    </form.Field>
  )

  return (
    <form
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
        {operator.preview && (
          <p className="text-xs text-fg-muted">Preview simulates sign-in and renewal locally. Use dummy credentials.</p>
        )}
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
                change={(v) => setManual(v === "manual")}
              />
              <label className="grid gap-1.5">
                Issuer URL (optional){input("issuer", { placeholder: origin })}
              </label>
              {manual && (
                <>
                  <label className="grid gap-1.5">
                    Authorization URL{input("authorization", { required: true })}
                  </label>
                  <label className="grid gap-1.5">
                    Token URL{input("token", { required: true })}
                  </label>
                  <label className="grid gap-1.5">
                    Revocation URL (optional){input("revocation", {})}
                  </label>
                </>
              )}
              {(invalid || discover.failure !== undefined) && (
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
                    Redirect URI<Input readOnly value={review.callback} onFocus={(e) => e.currentTarget.select()} />
                  </label>
                  <p className="text-xs text-fg-muted">
                    Register this redirect URI with your provider. EnvoyOS saves the client for future sign-ins.
                  </p>
                  <label className="grid gap-1.5">
                    Client ID{input("clientId", { autoComplete: "off", required: true, maxLength: 2048 })}
                  </label>
                </>
              )}
              {(mode === "manual" || mode === "register") && (
                <Choice label="Client authentication" options={methods} value={method} change={setMethod} />
              )}
              {mode === "manual" && method !== "none" && (
                <label className="grid gap-1.5">
                  Client secret{input("clientSecret", {
                    type: "password",
                    autoComplete: "new-password",
                    required: true,
                    maxLength: 2048
                  })}
                </label>
              )}
              <section className="grid gap-2">
                <strong>Permissions</strong>
                <div className="grid max-h-44 gap-2 overflow-auto">
                  {[...required, ...available].map((scope) => (
                    <label key={scope} className="flex items-center gap-2 wrap-anywhere">
                      <Checkbox
                        disabled={required.includes(scope)}
                        checked={required.includes(scope) || extra.includes(scope)}
                        onCheckedChange={(v) =>
                          setExtra(v === true ? [...extra, scope] : extra.filter((s) => s !== scope))}
                      />
                      {scope}
                      {required.includes(scope) && <span className="ml-auto text-xs text-fg-muted">Required</span>}
                    </label>
                  ))}
                </div>
                <label className="grid gap-1.5">
                  Additional scopes{input("scopes", { placeholder: "Separate with spaces" })}
                </label>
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
