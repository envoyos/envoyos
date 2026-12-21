/**
 * Review an owner-supplied document locally before attaching credentials.
 * @stability unstable
 * @since 0.0.1
 */
import type { Requirement } from "@envoyos/protocol/Integrations"
import { importApi } from "@envoyos/protocol/OpenApi"
import { inspectApi, selectRoutes } from "@envoyos/protocol/OpenApiRoutes"
import { useMutation } from "@envoyos/react/Requests"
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
import { GlobeIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Textarea } from "@envoyos/ui/textarea"
import { Redacted, Result, Schema } from "effect"
import { Atom } from "effect/reactivity"
import { useState } from "react"
import { parse } from "yaml"
import { Choice } from "../../../components/Choice.tsx"
import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { oauthExample, sample } from "../model/apiExamples.ts"
import { ApiSignIn } from "./ApiSignIn.tsx"
import { BindingDialog } from "./BindingDialog.tsx"

const metadata = Schema.Struct({
  info: Schema.optionalKey(Schema.Struct({ title: Schema.String })),
  servers: Schema.optionalKey(Schema.Array(Schema.Struct({ url: Schema.String })))
})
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
  const command = operator.command("importOpenApi")
  const { result, submit } = useMutation(command)
  const [source, setSource] = useState("")
  const [server, setServer] = useState("")
  const [review, setReview] = useState<Review>()
  const [selected, setSelected] = useState<Array<string>>([])
  const [error, setError] = useState("")
  const [account, setAccount] = useState("")
  const [oauth, setOauth] = useState<typeof importApi.Type>()
  const [useOAuth, setUseOAuth] = useState(true)
  const [grant, setGrant] = useState(false)
  const routes = review?.routes ?? []
  const auth = [...new Set(routes.filter((r) => selected.includes(r.id) && r.auth).map((r) => r.auth))]
  const chosen = routes.filter((r) => selected.includes(r.id))
  const requiredOAuth = chosen.some((r) => r.oauth)
  const signIn = auth.length === 1 && auth[0] === "Authorization" && (requiredOAuth || useOAuth)
  const info = review && Schema.is(metadata)(review.document) ? review.document.info?.title ?? "" : ""

  function dismiss() {
    command.registry.set(command.atom, Atom.Reset)
    close()
  }

  useSavedChange(result._tag === "Success" && !result.waiting, undefined, () => {
    if (result._tag === "Success" && Schema.is(Schema.Struct({ id: Schema.String }))(result.value)) {
      setAccount(result.value.id)
      setSource("")
      setReview(undefined)
      command.registry.set(command.atom, Atom.Reset)
    }
  })

  function inspect() {
    if (source.length > 1048576) return setError("Use a document up to 1 MiB.")
    let doc: unknown
    try {
      doc = parse(source, { maxAliasCount: 0, schema: "core" })
      if (!Schema.is(Schema.JsonObject)(doc)) return setError("Paste an OpenAPI JSON or YAML object.")
    } catch {
      return setError("Check the JSON or YAML syntax. YAML aliases are disabled.")
    }
    const url = server.trim() || (Schema.is(metadata)(doc) ? doc.servers?.[0]?.url : "") || ""
    setServer(url)
    const inspected = inspectApi(doc, url)
    if (Result.isFailure(inspected)) return setError(inspected.failure.message)

    setReview({ ...inspected.success, document: doc, server: url })
    setSelected([])
    setError("")
  }

  if (grant) return <BindingDialog initialAccount={account} close={dismiss} />
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !result.waiting) dismiss()
      }}
    >
      <DialogContent className="sm:w-[600px]" showClose={!result.waiting}>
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
                setAccount(id)
                setSource("")
                setReview(undefined)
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
                  dismiss()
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
                const form = new FormData(event.currentTarget)
                const key = String(form.get("secret") ?? "").trim()
                const row = {
                  document: review.document,
                  server: review.server,
                  namespace: String(form.get("namespace")).trim(),
                  label: String(form.get("label")).trim(),
                  selected,
                  ...(key && { key: Redacted.make(key) })
                }
                if (!Schema.is(importApi)(row)) {
                  return setError("Check the account name, namespace, selection and credential.")
                }
                const selection = selectRoutes(row, signIn)
                if (Result.isFailure(selection)) return setError("Choose operations that use the same credential.")
                if (
                  requirement?.operations.some((name) => !selection.success.routes.some((route) => route.id === name))
                ) {
                  return setError("Include the app’s required operations and use its requested namespace.")
                }
                setError("")
                if (signIn) return setOauth(row)
                submit({ row, key: crypto.randomUUID(), value: "" })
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
                        <label className="grid gap-1.5">
                          Account name<Input name="label" required maxLength={128} defaultValue={info} />
                        </label>
                        <label className="grid gap-1.5">
                          Namespace<Input
                            name="namespace"
                            required
                            pattern="[a-z][a-z0-9\x2d]*"
                            maxLength={40}
                            title="Start with a lowercase letter. Use lowercase letters, digits and hyphens."
                            defaultValue={requirement?.operations[0]?.split(".")[1] ??
                              info.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}
                          />
                        </label>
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
                        <label key={auth[0]} className="grid gap-1.5">
                          {auth[0] === "Authorization" ? "Bearer token" : "API key for " + auth[0]}
                          <Input name="secret" type="password" autoComplete="new-password" required maxLength={2048} />
                          <span className="text-xs text-fg-muted">
                            {operator.preview
                              ? "Use a dummy value in preview."
                              : "Only enter a key intended for " + review.origin + "."}
                          </span>
                        </label>
                      )}
                      {auth.length > 1 && <p role="alert">Select one authentication method per import.</p>}
                      {selected.length > 250 && <p role="alert">Select up to 250 operations.</p>}
                    </>
                  )}
                {error && <p role="alert" className="text-danger">{error}</p>}
                {result._tag === "Failure" && (
                  <p role="alert" className="text-danger">
                    {failureMessage(result) ??
                      "Import failed. Check for a duplicate operation or account and try again."}
                  </p>
                )}
              </DialogBody>
              <DialogFooter>
                {review
                  ? (
                    <Button
                      type="button"
                      disabled={result.waiting}
                      onClick={() => {
                        setReview(undefined)
                        setError("")
                        command.registry.set(command.atom, Atom.Reset)
                      }}
                    >
                      Back
                    </Button>
                  )
                  : <DialogClose>Cancel</DialogClose>}
                <Button
                  type="submit"
                  loading={result.waiting}
                  disabled={result.waiting ||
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
