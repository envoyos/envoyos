/**
 * Provider writes are one-way. Credentials never return in status or the request history.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent } from "@envoyos/protocol/Agent"
import type { HostProviders, ProviderRequest } from "@envoyos/protocol/HostProviders"
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Input } from "@envoyos/ui/input"
import { NativeSelect } from "@envoyos/ui/native-select"
import { useState } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import type { DisplayRecord } from "../../../lib/displayRecord.ts"
import { humanize } from "../../../lib/humanize.ts"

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

/** @internal */
export function ProviderSettings({ status, send, disabled, rows, history }: Props) {
  const [edit, select] = useState<
    { choice: typeof choices[number]; mode: "apply" | "disable" | "environment"; revision: number }
  >()
  const selected = edit?.choice.id
  const target = selected === "backup" ? status.archive : selected === "r2" ? status.files : undefined
  const [amazon, setAmazon] = useState(false)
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
                  Last successful {last.action.endsWith("test") ? "test" : "save"} on{" "}
                  {new Date(last.at).toLocaleString()}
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
                          <time>{new Date(row.at).toLocaleString()}</time>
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
            <form
              autoComplete="off"
              onSubmit={(event) => {
                event.preventDefault()
                const fields: Record<string, string> = {}
                if (edit.mode === "apply") {
                  for (const [key, value] of new FormData(event.currentTarget)) {
                    if (typeof value === "string") fields[key] = value
                  }
                }
                const submitter = event.nativeEvent instanceof SubmitEvent ? event.nativeEvent.submitter : null
                const mode = edit.mode === "apply" && submitter?.getAttribute("value") !== "apply" ? "test" : edit.mode
                const keep: Array<string> = []
                for (const [name, , secret] of edit.choice.inputs) {
                  if (secret && fields[name] === "" && status[edit.choice.id] === "managed") {
                    delete fields[name]
                    keep.push(name)
                  }
                }
                send({ action: "provider", provider: edit.choice.id, mode, fields, keep, revision: edit.revision })
                event.currentTarget.reset()
                select(undefined)
              }}
            >
              <DialogHeader>
                <DialogTitle>{edit.choice.name}</DialogTitle>
              </DialogHeader>
              <DialogBody>
                {edit.mode === "apply" ?
                  (
                    <div className="grid gap-3">
                      <p>{edit.choice.hint}</p>
                      {(selected === "r2" || selected === "backup") && (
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
                          <label className="grid gap-1" key={amazon ? "aws" : "cf"}>
                            {amazon ? "AWS region" : "Cloudflare account ID"}
                            <Input
                              required
                              name={amazon ? "region" : "account"}
                              readOnly={!!target}
                              placeholder={amazon ? "us-east-1" : "32 characters"}
                              pattern={amazon ? "[a-z]{2}(?:-[a-z]+){1,3}-[1-9]" : "[a-f0-9]{32}"}
                              defaultValue={(amazon ? target?.region : target?.endpoint.slice(8, 40)) ?? ""}
                            />
                          </label>
                          {selected === "backup" && (
                            <label className="grid gap-1">
                              Retention in days
                              <Input
                                type="number"
                                name="retentionDays"
                                min={1}
                                max={3650}
                                required
                                defaultValue={String(target?.retentionDays ?? 30)}
                              />
                            </label>
                          )}
                          <p className="text-xs text-fg-muted">
                            Testing lists the prefix, writes a temporary object, verifies its checksum and checks
                            deletion.
                          </p>
                        </>
                      )}
                      {edit.choice.id === "axiom" && (
                        <label className="grid gap-1">
                          Region<NativeSelect required name="region">
                            <option value="eu-central-1.aws.edge.axiom.co">EU</option>
                            <option value="us-east-1.aws.edge.axiom.co">US</option>
                          </NativeSelect>
                        </label>
                      )}
                      {edit.choice.inputs.map(([name, label, secret]) => (
                        <label key={name} className="grid gap-1">
                          {label}
                          <Input
                            required={!secret || status[edit.choice.id] !== "managed"}
                            placeholder={secret && status[edit.choice.id] === "managed"
                              ? "Leave blank to keep"
                              : undefined}
                            readOnly={name === "bucket" && !!target}
                            defaultValue={name === "bucket" ? target?.bucket ?? "" : ""}
                            maxLength={4096}
                            type={secret ? "password" : "text"}
                            autoComplete="off"
                            name={name}
                          />
                        </label>
                      ))}
                    </div>
                  ) :
                  (
                    <div className="grid gap-2">
                      <p>
                        {edit.mode === "disable"
                          ? "Disable this service here? Existing data stays with the provider."
                          : "Remove the saved override and use the deployment settings?"}{" "}
                        The server will briefly restart.
                      </p>
                      <p>
                        {{
                          r2:
                            "First move files to local storage and release rollback copies in Storage. Objects left in the bucket stay there.",
                          backup:
                            "The backup destination and its retention setting will be removed. Existing archives stay in the bucket.",
                          axiom: "Direct export stops. Local diagnostics remain available.",
                          telegram: "Bot commands and alerts may stop. Inbox stays available."
                        }[edit.choice.id]}
                      </p>
                      {Array.isArray(apps) && apps.length > 0 && (
                        <p>
                          <span className="block font-medium">Affected apps</span>
                          {apps.join(", ")}
                        </p>
                      )}
                    </div>
                  )}
                {edit.revision !== status.revision && (
                  <p role="alert">
                    Settings changed. Check which credentials you want to keep.
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => select({ ...edit, revision: status.revision })}
                    >
                      Use revision {status.revision}
                    </Button>
                  </p>
                )}
              </DialogBody>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => select(undefined)}>Cancel</Button>
                {edit.mode === "apply" && (
                  <Button
                    type="submit"
                    variant="secondary"
                    value="test"
                    disabled={disabled || edit.revision !== status.revision}
                  >
                    Test only
                  </Button>
                )}
                <Button type="submit" value="apply" disabled={disabled || edit.revision !== status.revision}>
                  Review change
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </section>
  )
}
