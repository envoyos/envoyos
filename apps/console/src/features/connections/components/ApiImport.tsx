/**
 * Add any other API from its OpenAPI description. The document stays in the browser until the owner saves.
 * @stability unstable
 * @since 0.0.1
 */
import type { Requirement } from "@envoyos/protocol/Integrations"
import type { ImportApi } from "@envoyos/protocol/OpenApi"
import { inspectApi, selectRoutes } from "@envoyos/protocol/OpenApiRoutes"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { DialogBody, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { FileInput } from "@envoyos/ui/file-input"
import { Input } from "@envoyos/ui/input"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { Textarea } from "@envoyos/ui/textarea"
import { useForm } from "@tanstack/react-form"
import { Exit, Option, Result, Schema } from "effect"
import { useState } from "react"
import { parse } from "yaml"

import { useWrite } from "../../../hooks/useWrite.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { importOpenApi } from "../atoms/accounts.ts"
import { openApiImportForm, OpenApiImportValues } from "../model/openApiImportForm.ts"
import { ApiActions } from "./ApiActions.tsx"
import { ApiSignIn } from "./ApiSignIn.tsx"

const metadata = Schema.Struct({
  info: Schema.optionalKey(Schema.Struct({ title: Schema.String })),
  servers: Schema.optionalKey(Schema.Array(Schema.Struct({ url: Schema.String })))
})
const readMetadata = Schema.decodeUnknownOption(metadata)

const readJsonObject = Schema.decodeUnknownOption(Schema.JsonObject)

const maximumBytes = 1_048_576

type Review = Result.Result.Success<ReturnType<typeof inspectApi>> & { document: Schema.JsonObject; server: string }

/**
 * Paste or choose the description, choose what apps can use, then paste a key or sign in. `saved` receives the new
 * account. An API with its own sign-in page leaves Console and returns to the accounts page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApiImport({ back, saved, requirement }: {
  back?: (() => void) | undefined
  saved: (account: string) => void
  requirement?: typeof Requirement.Type | undefined
}) {
  const write = useWrite(importOpenApi)
  const [source, setSource] = useState("")
  const [server, setServer] = useState("")
  const [review, setReview] = useState<Review>()
  const [selected, setSelected] = useState<ReadonlyArray<string>>([])
  const [error, setError] = useState("")
  const [oauth, setOauth] = useState<typeof ImportApi.Type>()
  const [useOAuth, setUseOAuth] = useState(true)
  // The names the document suggests. `useForm` resets an untouched form to changed defaults on render, so they live
  // here rather than only in `form.reset`.
  const [defaults, setDefaults] = useState<OpenApiImportValues>({ label: "", namespace: "", secret: "" })

  const chosen = review?.routes.filter((route) => selected.includes(route.id)) ?? []
  const auth = [...new Set(chosen.flatMap((route) => route.auth ? [route.auth] : []))]
  const requiredOAuth = chosen.some((route) => route.oauth)
  const eitherSignIn = auth.length === 1 && auth[0] === "Authorization" && !requiredOAuth
  const signIn = auth.length === 1 && auth[0] === "Authorization" && (requiredOAuth || useOAuth)
  const keyed = auth.length === 1 && !signIn
  const blocked = !review
    ? undefined
    : !review.routes.length
    ? "EnvoyOS can’t use anything in this description yet."
    : auth.length > 1
    ? "These use different keys. Add the API once for each key."
    : selected.length > 250
    ? "Choose 250 or fewer."
    : undefined

  const schema = review ? openApiImportForm({ ...review, selected }, keyed) : OpenApiImportValues
  const form = useForm({
    defaultValues: defaults,
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) => {
      if (!review) return

      const row = Schema.decodeSync(openApiImportForm({ ...review, selected }, keyed))(value)
      const selection = selectRoutes(row, signIn)
      if (Result.isFailure(selection)) return setError("These use different keys. Add the API once for each key.")
      if (requirement?.operations.some((name) => !selection.success.routes.some((route) => route.id === name))) {
        return setError("The app needs more than this. Choose all it asks for, and keep the short name.")
      }
      setError("")
      if (signIn) return setOauth(row)

      return write.submit(row).then((exit) => {
        if (Exit.isSuccess(exit)) saved(exit.value.id)
      })
    }
  })

  function inspect() {
    if (!source.trim()) return setError("Paste the API’s description, or choose its file.")
    if (source.length > maximumBytes) return setError("This description is over 1 MiB. Use a smaller one.")

    let parsed: unknown
    try {
      parsed = parse(source, { maxAliasCount: 0, schema: "core" })
    } catch {
      return setError("This isn’t valid JSON or YAML. YAML aliases don’t work here.")
    }
    const document = Option.getOrUndefined(readJsonObject(parsed))
    if (!document) return setError("This isn’t an OpenAPI description.")

    const described = Option.getOrUndefined(readMetadata(document))
    const url = server.trim() || described?.servers?.[0]?.url || ""
    const inspected = inspectApi(document, url)
    if (Result.isFailure(inspected)) return setError(inspected.failure.message)

    const title = described?.info?.title ?? ""
    const reads = inspected.success.routes.filter((route) => route.method === "GET").map((route) => route.id)
    const asked = requirement && [...requirement.operations, ...requirement.optionalOperations ?? []]
    const suggested = {
      label: title,
      namespace: requirement?.operations[0]?.split(".")[1] ??
        title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^[^a-z]+|-+$/g, "").slice(0, 40),
      secret: ""
    }

    setServer(url)
    setReview({ ...inspected.success, document, server: url })
    setSelected(asked ? inspected.success.routes.map((route) => route.id).filter((id) => asked.includes(id)) : reads)
    setError("")
    setDefaults(suggested)
    form.reset(suggested)
  }

  const text = (name: "label" | "namespace" | "secret", label: string, props: { type?: string; maxLength: number }) => (
    <form.Field name={name}>
      {(field) => {
        const issue = fieldError(field.state.meta)

        return (
          <Field invalid={!!issue}>
            <FieldLabel>{label}</FieldLabel>
            <Input
              {...props}
              {...props.type === "password" && { autoComplete: "new-password" }}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
            />
            {issue && <FieldError role="alert">{issue}</FieldError>}
          </Field>
        )
      }}
    </form.Field>
  )

  if (oauth) {
    return <ApiSignIn source={oauth} routes={chosen} setup={!!requirement} back={() => setOauth(undefined)} />
  }

  return (
    <form
      noValidate
      className="flex min-h-0 flex-col"
      onSubmit={(event) => {
        event.preventDefault()
        if (!review) return inspect()

        void form.handleSubmit()
      }}
    >
      <DialogHeader>
        <DialogTitle>{review ? defaults.label || "Add an API" : "Add an API"}</DialogTitle>
        <DialogDescription>
          {review ? review.origin : "Most APIs publish an OpenAPI file, in JSON or YAML."}
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
        {!review ?
          (
            <>
              <div className="grid gap-1.5">
                <label htmlFor="api-file">File</label>
                <FileInput
                  id="api-file"
                  accept=".json,.yaml,.yml,application/json"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0]
                    if (!file) return
                    if (file.size > maximumBytes) return setError("This file is over 1 MiB. Use a smaller one.")

                    setServer("")
                    setError("")
                    void file.text().then(setSource)
                  }}
                />
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="api-source">Or paste it here</label>
                <Textarea
                  id="api-source"
                  autoResize={false}
                  className="min-h-40 font-mono text-xs"
                  spellCheck={false}
                  value={source}
                  onChange={(event) => {
                    setSource(event.target.value)
                    setServer("")
                  }}
                />
              </div>
              <Disclosure label="More options">
                <Field>
                  <FieldLabel>Server address</FieldLabel>
                  <Input
                    placeholder="The first one in the file"
                    value={server}
                    onChange={(event) => setServer(event.currentTarget.value)}
                  />
                </Field>
              </Disclosure>
            </>
          ) :
          (
            <>
              {review.routes.length > 0 && (
                <ApiActions routes={review.routes} selected={selected} change={setSelected} />
              )}
              {eitherSignIn && (
                <SegmentedControl
                  block
                  aria-label="How to sign in"
                  value={useOAuth ? "page" : "key"}
                  onValueChange={(value) => setUseOAuth(value === "page")}
                >
                  <SegmentedControlItem value="page">Sign in on its page</SegmentedControlItem>
                  <SegmentedControlItem value="key">Paste a key</SegmentedControlItem>
                </SegmentedControl>
              )}
              {keyed && <div key={auth[0]}>{text("secret", "Key", { type: "password", maxLength: 2048 })}</div>}
              <Disclosure label="More options">
                <div className="grid gap-3 sm:grid-cols-2">
                  {text("label", "Name", { maxLength: 128 })}
                  {text("namespace", "Short name", { maxLength: 40 })}
                </div>
                {review.skipped.length > 0 && (
                  <div className="grid gap-1.5 text-xs text-fg-muted">
                    Left out, because EnvoyOS can’t use them
                    <ul className="max-h-24 overflow-auto wrap-anywhere">
                      {review.skipped.map((line) => <li key={line}>{line}</li>)}
                    </ul>
                  </div>
                )}
              </Disclosure>
            </>
          )}
        {(blocked || error) && <p role="alert" className="text-danger-fg">{blocked ?? error}</p>}
        {write.message() && <p role="alert" className="text-danger-fg">{write.message()}</p>}
      </DialogBody>
      <DialogFooter>
        {review || back
          ? (
            <Button
              type="button"
              variant="secondary"
              disabled={write.pending}
              onClick={() => {
                if (!review) return back?.()

                setReview(undefined)
                setError("")
                write.reset()
              }}
            >
              Back
            </Button>
          )
          : <DialogClose size="md">Cancel</DialogClose>}
        <Button
          type="submit"
          loading={write.pending}
          disabled={write.pending || !!review && (!selected.length || !!blocked)}
        >
          {!review || signIn ? "Continue" : "Connect"}
        </Button>
      </DialogFooter>
    </form>
  )
}
