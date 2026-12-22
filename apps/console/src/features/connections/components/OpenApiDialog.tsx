/**
 * Review an owner-supplied document locally before attaching credentials.
 * @stability unstable
 * @since 0.0.1
 */
import type { Requirement } from "@envoyos/protocol/Integrations"
import type { importApi } from "@envoyos/protocol/OpenApi"
import { inspectApi, selectRoutes } from "@envoyos/protocol/OpenApiRoutes"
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
import { GlobeIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Textarea } from "@envoyos/ui/textarea"
import { useForm } from "@tanstack/react-form"
import { Exit, Option, Result, Schema } from "effect"
import { useState } from "react"
import { parse } from "yaml"

import { Choice } from "../../../components/Choice.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { importOpenApi } from "../atoms/accounts.ts"
import { oauthExample, sample } from "../model/apiExamples.ts"
import { openApiImportForm, OpenApiImportValues } from "../model/openApiImportForm.ts"
import { ApiSignIn } from "./ApiSignIn.tsx"
import { BindingDialog } from "./BindingDialog.tsx"

const metadata = Schema.Struct({
  info: Schema.optionalKey(Schema.Struct({ title: Schema.String })),
  servers: Schema.optionalKey(Schema.Array(Schema.Struct({ url: Schema.String })))
})
const readMetadata = Schema.decodeUnknownOption(metadata)

const readJsonObject = Schema.decodeUnknownOption(Schema.JsonObject)

type Review = Result.Result.Success<ReturnType<typeof inspectApi>> & { document: Schema.JsonObject; server: string }

/** @internal */
export function OpenApiDialog(
  { close, grantImported, requirement }: {
    close: () => void
    grantImported?: (account: string) => void
    requirement?: typeof Requirement.Type
  }
) {
  const { operator } = useScreen()
  const write = useWrite(importOpenApi)
  const [source, setSource] = useState("")
  const [server, setServer] = useState("")
  const [review, setReview] = useState<Review>()
  const [selected, setSelected] = useState<Array<string>>([])
  const [error, setError] = useState("")
  const [account, setAccount] = useState("")
  const [oauth, setOauth] = useState<typeof importApi.Type>()
  const [useOAuth, setUseOAuth] = useState(true)
  const [grant, setGrant] = useState(false)
  // The names the document suggests. `useForm` resets an untouched form to changed defaults on render, so they live
  // here rather than only in `form.reset`.
  const [defaults, setDefaults] = useState<OpenApiImportValues>({ label: "", namespace: "", secret: "" })
  const routes = review?.routes ?? []
  const auth = [...new Set(routes.filter((r) => selected.includes(r.id) && r.auth).map((r) => r.auth))]
  const chosen = routes.filter((r) => selected.includes(r.id))
  const requiredOAuth = chosen.some((r) => r.oauth)
  const signIn = auth.length === 1 && auth[0] === "Authorization" && (requiredOAuth || useOAuth)
  const keyed = auth.length === 1 && !signIn
  const schema = review ? openApiImportForm({ ...review, selected }, keyed) : OpenApiImportValues
  const form = useForm({
    defaultValues: defaults,
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) => {
      if (!review) return
      const row = Schema.decodeSync(openApiImportForm({ ...review, selected }, keyed))(value)
      const selection = selectRoutes(row, signIn)
      if (Result.isFailure(selection)) return setError("Choose operations that use the same credential.")
      if (requirement?.operations.some((name) => !selection.success.routes.some((route) => route.id === name))) {
        return setError("Include the app’s required operations and use its requested namespace.")
      }
      setError("")
      if (signIn) return setOauth(row)

      return write.submit(row).then((exit) => {
        if (Exit.isFailure(exit)) return
        connected(exit.value.id)
        write.reset()
      })
    }
  })

  function connected(id: string) {
    setAccount(id)
    setSource("")
    setReview(undefined)
  }

  function inspect() {
    if (source.length > 1048576) return setError("Use a document up to 1 MiB.")
    let parsed: unknown
    try {
      parsed = parse(source, { maxAliasCount: 0, schema: "core" })
    } catch {
      return setError("Check the JSON or YAML syntax. YAML aliases are disabled.")
    }
    const doc = Option.getOrUndefined(readJsonObject(parsed))
    if (!doc) return setError("Paste an OpenAPI JSON or YAML object.")
    const described = Option.getOrUndefined(readMetadata(doc))
    const url = server.trim() || described?.servers?.[0]?.url || ""
    setServer(url)
    const inspected = inspectApi(doc, url)
    if (Result.isFailure(inspected)) return setError(inspected.failure.message)

    const title = described?.info?.title ?? ""
    setReview({ ...inspected.success, document: doc, server: url })
    setSelected([])
    setError("")
    const suggested = {
      label: title,
      namespace: requirement?.operations[0]?.split(".")[1] ??
        title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40),
      secret: ""
    }
    setDefaults(suggested)
    form.reset(suggested)
  }

  if (grant) return <BindingDialog initialAccount={account} close={close} />
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !write.pending) close()
      }}
    >
      <DialogContent className="sm:w-[600px]" showClose={!write.pending}>
        <DialogHeader>
          <DialogTitle>
            {oauth
              ? "Connect with OAuth"
              : account
              ? "Account connected"
              : review
              ? "Choose operations"
              : "Import OpenAPI"}
          </DialogTitle>
          <DialogDescription>
            {oauth ? "Review the provider and permissions before signing in." : account
              ? "Grant an app access to start using these tools. You can also do this later in App access."
              : review
              ? "Only selected operations become tools. Writes require approval."
              : "Paste an OpenAPI 3.0 or 3.1 document without credentials. Review the server before adding a key."}
          </DialogDescription>
        </DialogHeader>
        {oauth ?
          (
            <ApiSignIn
              source={oauth}
              routes={chosen}
              setup={!!requirement}
              back={() => setOauth(undefined)}
              done={(id) => {
                setOauth(undefined)
                connected(id)
              }}
            />
          ) :
          account ?
          (
            <DialogFooter>
              <DialogClose>Done</DialogClose>
              <Button
                onClick={() => {
                  if (!grantImported) return setGrant(true)
                  close()
                  grantImported(account)
                }}
              >
                Grant app access
              </Button>
            </DialogFooter>
          ) :
          (
            <form
              className="flex min-h-0 flex-col"
              onSubmit={(event) => {
                event.preventDefault()
                if (!review) return inspect()
                void form.handleSubmit()
              }}
            >
              <DialogBody className="grid grid-cols-1 gap-4">
                {!review ?
                  (
                    <div className="grid gap-3">
                      <div className="flex items-center justify-between">
                        <label htmlFor="api-source">JSON or YAML</label>
                        {operator.preview && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              setSource(sample)
                              setServer("")
                              setError("")
                            }}
                          >
                            Use example
                          </Button>
                        )}
                      </div>
                      {operator.preview && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setSource(oauthExample)
                            setServer("")
                            setError("")
                          }}
                        >
                          Use OAuth example
                        </Button>
                      )}
                      <Textarea
                        id="api-source"
                        autoResize={false}
                        className="min-h-52 font-mono text-xs"
                        spellCheck={false}
                        value={source}
                        onChange={(event) => {
                          setSource(event.target.value)
                          setServer("")
                        }}
                        required
                      />
                      <label className="grid gap-1.5">
                        Server URL<Input
                          placeholder="Use the first server in the document"
                          value={server}
                          onChange={(event) => setServer(event.target.value)}
                        />
                      </label>
                    </div>
                  ) :
                  (
                    <>
                      <div className="flex items-center gap-2 rounded-lg border border-hairline bg-field p-3">
                        <GlobeIcon size={16} />
                        <code className="text-xs wrap-anywhere">{review.server}</code>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <form.Field name="label">
                          {(field) => (
                            <Field invalid={!!fieldError(field.state.meta)}>
                              <FieldLabel>Account name</FieldLabel>
                              <Input
                                maxLength={128}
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
                        <form.Field name="namespace">
                          {(field) => (
                            <Field invalid={!!fieldError(field.state.meta)}>
                              <FieldLabel>Namespace</FieldLabel>
                              <Input
                                maxLength={40}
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
                      </div>
                      <div className="grid min-w-0 gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="mr-auto text-xs text-fg-muted">
                            {selected.length} of {routes.length} selected
                          </span>
                          <Button
                            size="sm"
                            type="button"
                            onClick={() => setSelected(routes.filter((r) => r.method === "GET").map((r) => r.id))}
                          >
                            Reads only
                          </Button>
                          <Button
                            size="sm"
                            type="button"
                            onClick={() =>
                              setSelected(selected.length === routes.length ? [] : routes.map((r) => r.id))}
                          >
                            {selected.length === routes.length ? "Clear all" : "Select all"}
                          </Button>
                        </div>
                        {!!routes.length && (
                          <div className="max-h-60 divide-y divide-hairline overflow-y-auto rounded-lg border border-hairline">
                            {routes.map((route) => (
                              <label
                                key={route.id}
                                className="flex cursor-pointer items-start gap-3 p-3 hover:bg-hover"
                              >
                                <Checkbox
                                  checked={selected.includes(route.id)}
                                  onCheckedChange={(checked) =>
                                    setSelected((ids) =>
                                      checked ? [...ids, route.id] : ids.filter((id) => id !== route.id)
                                    )}
                                />
                                <span className="grid min-w-0 flex-1 gap-1 wrap-anywhere">
                                  <strong>{route.description}</strong>
                                  <code className="text-xs text-fg-muted">
                                    {route.id}
                                  </code>
                                </span>
                                <span
                                  className={route.method === "GET"
                                    ? "text-xs text-fg-muted"
                                    : "text-xs text-warning-fg"}
                                >
                                  {route.method === "GET" ? "Read" : "Approval"}
                                </span>
                              </label>
                            ))}
                          </div>
                        )}
                        {!routes.length && <p role="alert">No supported operations in this document.</p>}
                        {!!review.skipped.length && (
                          <details className="text-xs text-fg-muted">
                            <summary className="cursor-pointer">{review.skipped.length} skipped</summary>
                            <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap wrap-anywhere">{review.skipped.join("\n")}</pre>
                          </details>
                        )}
                      </div>
                      {auth.length === 1 && auth[0] === "Authorization" && !requiredOAuth && (
                        <Choice
                          label="Authentication"
                          options={["OAuth", "Bearer token"]}
                          value={useOAuth ? "OAuth" : "Bearer token"}
                          change={(value) => setUseOAuth(value === "OAuth")}
                        />
                      )}
                      {auth.length === 1 && !signIn && (
                        <form.Field key={auth[0]} name="secret">
                          {(field) => (
                            <Field invalid={!!fieldError(field.state.meta)}>
                              <FieldLabel>
                                {auth[0] === "Authorization" ? "Bearer token" : "API key for " + auth[0]}
                              </FieldLabel>
                              <Input
                                type="password"
                                autoComplete="new-password"
                                maxLength={2048}
                                value={field.state.value}
                                onBlur={field.handleBlur}
                                onChange={(event) => field.handleChange(event.currentTarget.value)}
                              />
                              <span className="text-xs text-fg-muted">
                                {operator.preview
                                  ? "Use a dummy value in preview."
                                  : "Only enter a key intended for " + review.origin + "."}
                              </span>
                              {fieldError(field.state.meta) && (
                                <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                              )}
                            </Field>
                          )}
                        </form.Field>
                      )}
                      {auth.length > 1 && <p role="alert">Select one authentication method per import.</p>}
                      {selected.length > 250 && <p role="alert">Select up to 250 operations.</p>}
                    </>
                  )}
                {error && <p role="alert" className="text-danger">{error}</p>}
                {write.result._tag === "Failure" && (
                  <p role="alert" className="text-danger">
                    {failureMessage(write.result) ??
                      "Import failed. Check for a duplicate operation or account and try again."}
                  </p>
                )}
              </DialogBody>
              <DialogFooter>
                {review
                  ? (
                    <Button
                      type="button"
                      disabled={write.pending}
                      onClick={() => {
                        setReview(undefined)
                        setError("")
                        write.reset()
                      }}
                    >
                      Back
                    </Button>
                  )
                  : <DialogClose>Cancel</DialogClose>}
                <Button
                  type="submit"
                  loading={write.pending}
                  disabled={write.pending ||
                    !!review && (!selected.length || selected.length > 250 || auth.length > 1)}
                >
                  {signIn ? "Set up OAuth" : review ? "Import tools" : "Review operations"}
                </Button>
              </DialogFooter>
            </form>
          )}
      </DialogContent>
    </Dialog>
  )
}
