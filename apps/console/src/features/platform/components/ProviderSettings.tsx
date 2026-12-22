/**
 * Provider writes are one-way. Credentials never return in status or the request history.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent } from "@envoyos/protocol/Agent"
import type { HostProviders, ProviderRequest } from "@envoyos/protocol/HostProviders"
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { Input } from "@envoyos/ui/input"
import { NativeSelect } from "@envoyos/ui/native-select"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { type ComponentProps, type ReactNode, useMemo, useState } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import type { DisplayRecord } from "../../../lib/displayRecord.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import { providerCredentialsForm } from "../model/providerCredentialsForm.ts"

type Provider = typeof ProviderRequest.Type["provider"]
type Props = {
  status: typeof HostProviders.Type
  history: typeof Agent.Type["history"]
  rows: ReadonlyArray<DisplayRecord>
  disabled: boolean
  send: (request: typeof ProviderRequest.Type) => void
}
const bucketFields = [
  ["bucket", "Bucket", false],
  ["access", "Access key ID", true],
  ["secret", "Secret access key", true]
] as const

const choices: ReadonlyArray<
  { id: Provider; name: string; hint: string; inputs: ReadonlyArray<readonly [string, string, boolean]> }
> = [
  {
    id: "r2",
    name: "File storage",
    hint:
      "Use a private bucket. Allow list, read, write and delete under primary/. After saving, move files from Storage.",
    inputs: bucketFields
  },
  {
    id: "backup",
    name: "Backup destination",
    hint:
      "Use another private bucket and separate keys for recovery/. EnvoyOS copies encrypted snapshots here and checks them after upload.",
    inputs: bucketFields
  },
  {
    id: "telegram",
    name: "Telegram",
    hint:
      "Use the token from BotFather. The test checks the bot identity. Saving registers this installation as its webhook.",
    inputs: [["token", "Bot token", true]]
  },
  {
    id: "axiom",
    name: "Axiom",
    hint:
      "The server sends synthetic records to all three datasets and reads the log and trace back. Saving sends telemetry directly to Axiom.",
    inputs: [
      ["logs", "Logs dataset", false],
      ["traces", "Traces dataset", false],
      ["metrics", "Metrics dataset", false],
      ["read", "Read token", true],
      ["ingest", "Ingest token", true]
    ]
  }
]

const modes = { environment: "Deployment defaults", managed: "Managed in Console", disabled: "Off" }

const consequences: Record<Provider, string> = {
  r2:
    "First move files to local storage and release rollback copies in Storage. Objects left in the bucket stay there.",
  backup: "The backup destination and its retention setting will be removed. Existing archives stay in the bucket.",
  axiom: "Direct export stops. Local diagnostics remain available.",
  telegram: "Bot commands and alerts may stop. Inbox stays available."
}

type Bucket = NonNullable<typeof HostProviders.Type["files"]>

function StaleRevision({ revision, refresh }: { revision: number; refresh: () => void }) {
  return (
    <p role="alert">
      Settings changed. Check which credentials you want to keep.
      <Button type="button" variant="secondary" onClick={refresh}>Use revision {revision}</Button>
    </p>
  )
}

function CredentialsForm({ choice, target, managed, amazon, setAmazon, disabled, stale, cancel, send }: {
  choice: typeof choices[number]
  target: Bucket | undefined
  managed: boolean
  amazon: boolean
  setAmazon: (amazon: boolean) => void
  disabled: boolean
  stale: ReactNode
  cancel: () => void
  send: (mode: "apply" | "test", fields: Record<string, string>, keep: ReadonlyArray<string>) => void
}) {
  const schema = useMemo(() => providerCredentialsForm(choice.id, { managed, amazon }), [choice.id, managed, amazon])

  const bucketTarget = choice.id === "r2" || choice.id === "backup"
  const defaultValues: Record<string, string> = {
    account: target?.endpoint.slice(8, 40) ?? "",
    region: choice.id === "axiom" ? "eu-central-1.aws.edge.axiom.co" : target?.region ?? "",
    retentionDays: String(target?.retentionDays ?? 30),
    ...Object.fromEntries(choice.inputs.map(([name]) => [name, name === "bucket" ? target?.bucket ?? "" : ""]))
  }
  const form = useForm({
    defaultValues,
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    // Enter only tests, as the server changes nothing until the owner reviews the change.
    onSubmitMeta: { mode: "test" as "apply" | "test" },
    onSubmit: ({ value, meta }) => {
      const fields: Record<string, string> = {}
      const keep: Array<string> = []
      for (const name of Object.keys(schema.fields)) {
        const secret = choice.inputs.some(([input, , hidden]) => input === name && hidden)
        if (secret && managed && value[name] === "") keep.push(name)
        else fields[name] = value[name] ?? ""
      }
      send(meta.mode, fields, keep)
    }
  })
  const input = (name: string, label: string, props: ComponentProps<typeof Input>) => (
    <form.Field key={name} name={name}>
      {(field) => (
        <Field invalid={!!fieldError(field.state.meta)}>
          <FieldLabel>{label}</FieldLabel>
          <Input
            {...props}
            name={name}
            value={field.state.value}
            onBlur={field.handleBlur}
            onChange={(event) => field.handleChange(event.target.value)}
          />
          {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
        </Field>
      )}
    </form.Field>
  )

  return (
    <form
      noValidate
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <DialogHeader>
        <DialogTitle>{choice.name}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <div className="grid gap-3">
          <p>{choice.hint}</p>
          {bucketTarget && (
            <>
              <label className="grid gap-1">
                Service
                <NativeSelect
                  value={amazon ? "s3" : "r2"}
                  disabled={!!target}
                  onChange={(event) => setAmazon(event.target.value === "s3")}
                >
                  <option value="r2">Cloudflare R2</option>
                  <option value="s3">Amazon S3</option>
                </NativeSelect>
              </label>
              {amazon
                ? input("region", "AWS region", { readOnly: !!target, placeholder: "us-east-1" })
                : input("account", "Cloudflare account ID", { readOnly: !!target, placeholder: "32 characters" })}
              {choice.id === "backup" &&
                input("retentionDays", "Retention in days", { type: "number", min: 1, max: 3650 })}
              <p className="text-xs text-fg-muted">
                Testing lists the prefix, writes a temporary object, verifies its checksum and checks deletion.
              </p>
            </>
          )}
          {choice.id === "axiom" && (
            <form.Field name="region">
              {(field) => (
                <Field>
                  <FieldLabel>Region</FieldLabel>
                  <NativeSelect value={field.state.value} onChange={(event) => field.handleChange(event.target.value)}>
                    <option value="eu-central-1.aws.edge.axiom.co">EU</option>
                    <option value="us-east-1.aws.edge.axiom.co">US</option>
                  </NativeSelect>
                </Field>
              )}
            </form.Field>
          )}
          {choice.inputs.map(([name, label, secret]) =>
            input(name, label, {
              placeholder: secret && managed ? "Leave blank to keep" : undefined,
              readOnly: name === "bucket" && !!target,
              maxLength: 4096,
              type: secret ? "password" : "text",
              autoComplete: "off"
            })
          )}
        </div>
        {stale}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={cancel}>Cancel</Button>
        <Button type="submit" variant="secondary" disabled={disabled}>Test only</Button>
        <Button type="button" disabled={disabled} onClick={() => void form.handleSubmit({ mode: "apply" })}>
          Review change
        </Button>
      </DialogFooter>
    </form>
  )
}

/**
 * Lists the object storage, backup, Telegram and Axiom providers with their status, and edits, tests or disables one.
 * @internal
 */
export function ProviderSettings({ status, send, disabled, rows, history }: Props) {
  const format = useFormat()
  const now = Date.now()
  const [edit, select] = useState<
    { choice: typeof choices[number]; mode: "apply" | "disable" | "environment"; revision: number }
  >()
  const [amazon, setAmazon] = useState(false)

  const selected = edit?.choice.id
  const target = selected === "backup" ? status.archive : selected === "r2" ? status.files : undefined
  const service = { r2: "Object storage", backup: "Backups", telegram: "Telegram", axiom: "Observability" }
  const apps = selected && rows.find((row) => row.name === service[selected])?.apps

  return (
    <section className="border-t pt-3">
      <h3 className="font-medium">Provider credentials</h3>
      <p className="my-2 text-xs text-fg-muted">
        Saving restarts the server. After a successful change, save a fresh recovery kit before revoking the old
        credentials.
      </p>
      {choices.map((choice) => {
        const id = choice.id
        const saved = status.credentials?.[id]
        const destination = id === "backup" ? status.archive : id === "r2" ? status.files : undefined
        const prefix = "configuration " + id + " "
        const receipts = history.filter((row) => row.action.startsWith(prefix))
        const last = receipts.find((row) => row.phase === "complete" && / (apply|test)$/.test(row.action))

        return (
          <div key={id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div className="min-w-0 grid gap-1 wrap-anywhere">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-medium">{choice.name}</span>
                <StatusValue name={saved?.configured ? modes[status[id] ?? "disabled"] : "Off"} />
              </div>
              {destination && (
                <p className="text-xs text-fg-muted">
                  <span className="block">{destination.endpoint}</span>
                  {destination.bucket}/{destination.prefix}
                  {destination.retentionDays &&
                    (
                      <span className="block">
                        Kept for {destination.retentionDays} days. Check Backups for verification.
                      </span>
                    )}
                </p>
              )}
              {last && (
                <p className="text-xs text-fg-muted">
                  Last successful {last.action.endsWith("test") ? "test" : "save"} on {format.when(last.at, now)}
                </p>
              )}
              {receipts[0]?.phase === "failed" && <p className="text-xs text-warning-fg">{receipts[0].message}</p>}
              {!!receipts.length && (
                <details className="text-xs text-fg-muted">
                  <summary className="cursor-pointer">Recent activity</summary>
                  <ol className="mt-1 grid gap-1">
                    {receipts.map((row) => (
                      <li key={row.id}>
                        <div className="flex flex-wrap items-center gap-3">
                          <time>{format.when(row.at, now)}</time>
                          <span>{humanize(row.action.slice(prefix.length))}</span>
                          <StatusValue name={row.phase} />
                        </div>
                        {row.phase !== "complete" && <p>{row.message}</p>}
                      </li>
                    ))}
                  </ol>
                </details>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {id !== "backup" && status[id] !== "environment" && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={disabled}
                  onClick={() => select({ choice, mode: "environment", revision: status.revision })}
                >
                  Use defaults
                </Button>
              )}
              {saved?.configured && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={disabled}
                  onClick={() => select({ choice, mode: "disable", revision: status.revision })}
                >
                  Disable
                </Button>
              )}
              <Button
                size="sm"
                variant="secondary"
                disabled={disabled}
                onClick={() => {
                  setAmazon(!!destination && destination.region !== "auto")
                  select({ choice, mode: "apply", revision: status.revision })
                }}
              >
                {status[choice.id] === "managed" ? "Rotate credentials" : "Configure"}
              </Button>
            </div>
          </div>
        )
      })}
      <Dialog
        open={!!edit}
        onOpenChange={(open) => {
          if (!open) select(undefined)
        }}
      >
        {edit && (
          <DialogContent>
            {edit.mode === "apply" ?
              (
                <CredentialsForm
                  choice={edit.choice}
                  target={target}
                  managed={status[edit.choice.id] === "managed"}
                  amazon={amazon}
                  setAmazon={setAmazon}
                  disabled={disabled || edit.revision !== status.revision}
                  stale={edit.revision !== status.revision && (
                    <StaleRevision
                      revision={status.revision}
                      refresh={() => select({ ...edit, revision: status.revision })}
                    />
                  )}
                  cancel={() => select(undefined)}
                  send={(mode, fields, keep) => {
                    send({ action: "provider", provider: edit.choice.id, mode, fields, keep, revision: edit.revision })
                    select(undefined)
                  }}
                />
              ) :
              (
                <form
                  noValidate
                  onSubmit={(event) => {
                    event.preventDefault()
                    send({
                      action: "provider",
                      provider: edit.choice.id,
                      mode: edit.mode,
                      fields: {},
                      keep: [],
                      revision: edit.revision
                    })
                    select(undefined)
                  }}
                >
                  <DialogHeader>
                    <DialogTitle>{edit.choice.name}</DialogTitle>
                  </DialogHeader>
                  <DialogBody>
                    <div className="grid gap-2">
                      <p>
                        {edit.mode === "disable"
                          ? "Disable this service here? Existing data stays with the provider."
                          : "Remove the saved override and use the deployment settings?"}{" "}
                        The server will briefly restart.
                      </p>
                      <p>{consequences[edit.choice.id]}</p>
                      {Array.isArray(apps) && apps.length > 0 && (
                        <p>
                          <span className="block font-medium">Affected apps</span>
                          {apps.join(", ")}
                        </p>
                      )}
                    </div>
                    {edit.revision !== status.revision && (
                      <StaleRevision
                        revision={status.revision}
                        refresh={() => select({ ...edit, revision: status.revision })}
                      />
                    )}
                  </DialogBody>
                  <DialogFooter>
                    <Button type="button" variant="ghost" onClick={() => select(undefined)}>Cancel</Button>
                    <Button type="submit" disabled={disabled || edit.revision !== status.revision}>
                      Review change
                    </Button>
                  </DialogFooter>
                </form>
              )}
          </DialogContent>
        )}
      </Dialog>
    </section>
  )
}
