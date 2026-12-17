/**
 * Provider writes are one-way. Credentials never return in status or the request history.
 * @stability unstable
 * @since 0.0.1
 */
import type { HostProviders, ProviderRequest } from "@envoyos/protocol/HostProviders"
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Input } from "@envoyos/ui/input"
import { useState } from "react"

type Provider = typeof ProviderRequest.Type["provider"]
type Props = {
  status: typeof HostProviders.Type
  disabled: boolean
  send: (request: typeof ProviderRequest.Type) => void
}
const choices: ReadonlyArray<
  { id: Provider; name: string; hint: string; inputs: ReadonlyArray<readonly [string, string, boolean]> }
> = [
  {
    id: "r2",
    name: "Cloudflare R2",
    hint:
      "Use a private bucket with read and write access. The test lists a prefix. Rotate keys for the same account and bucket to preserve access to files.",
    inputs: [
      ["account", "Cloudflare account ID", false],
      ["bucket", "Bucket", false],
      ["access", "Access key ID", true],
      ["secret", "Secret access key", true]
    ]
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
      "The server queries logs and traces and sends empty batches to all three datasets. Saving sends telemetry directly to Axiom.",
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
export function ProviderSettings({ status, send, disabled }: Props) {
  const [edit, select] = useState<
    { choice: typeof choices[number]; mode: "apply" | "disable" | "environment"; revision: number }
  >()
  return (
    <details className="border-t pt-3">
      <summary>Provider credentials</summary>
      <p className="my-2 text-xs text-fg-muted">
        Saving restarts the server. After a successful change, save a fresh recovery kit before revoking the old
        credentials.
      </p>
      {choices.map((choice) => (
        <div key={choice.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <div>
            {choice.name} · {modes[status[choice.id]]}
            {status.credentials && (
              <p className="text-xs text-fg-muted">
                {status.credentials[choice.id].configured ? "Configured" : "No saved credentials"}
                {!!status.credentials[choice.id].changedAt &&
                  " · Changed " + new Date(status.credentials[choice.id].changedAt).toLocaleString()}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {status[choice.id] !== "environment" && (
              <Button
                size="sm"
                variant="ghost"
                disabled={disabled}
                onClick={() => select({ choice, mode: "environment", revision: status.revision })}
              >
                Use defaults
              </Button>
            )}
            {status[choice.id] !== "disabled" && (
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
              onClick={() => select({ choice, mode: "apply", revision: status.revision })}
            >
              {status[choice.id] === "managed" ? "Rotate credentials" : "Configure"}
            </Button>
          </div>
        </div>
      ))}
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
                      {edit.choice.id === "axiom" && (
                        <label className="grid gap-1">
                          Region<select className="rounded border p-2" required name="region">
                            <option value="eu-central-1.aws.edge.axiom.co">EU</option>
                            <option value="us-east-1.aws.edge.axiom.co">US</option>
                          </select>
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
                    <p>
                      {edit.mode === "disable"
                        ? "Disable this service here? Existing data stays with the provider."
                        : "Remove the saved override and use the deployment settings?"} The server will briefly restart.
                    </p>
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
    </details>
  )
}
