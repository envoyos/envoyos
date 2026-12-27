/**
 * Confirms a restore point, a restore or the repair of an interrupted one, before the host touches an app's database.
 * @stability unstable
 * @since 0.0.1
 */
import type { HostStatus, Managed } from "@envoyos/protocol/Agent"
import { type Point, restoreBytes, type RestoreReceipt } from "@envoyos/protocol/AppPoints"
import { Button } from "@envoyos/ui/button"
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
import { useFormat } from "@envoyos/ui/format-provider"
import { InfoTip } from "@envoyos/ui/info-tip"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"

import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import { whenPhrase } from "../../../lib/whenPhrase.ts"
import type { HostRequests } from "../hooks/useHostRequests.ts"
import { restoring } from "../model/installation.ts"
import { slugConfirmForm } from "../model/slugConfirmForm.ts"

type Host = typeof HostStatus.Type

/**
 * What the owner chose: go back to a point, or resume a restore that stopped.
 * @internal
 */
export type RestoreChoice =
  | { readonly action: "restore"; readonly app: typeof Managed.Type; readonly point: typeof Point.Type }
  | { readonly action: "repairRestore"; readonly app: typeof RestoreReceipt.Type }

function Effects({ host, app, point }: { host: Host } & Extract<RestoreChoice, { action: "restore" }>) {
  const format = useFormat()
  const required = restoreBytes(app.databaseBytes, point.bytes)
  const free = host.diagnostics && host.diagnostics.capacity.freeDiskMiB * 1_048_576
  const short = free !== undefined && free < required

  return (
    <div className="grid gap-1 rounded-lg bg-field px-3 py-2.5 text-xs">
      <p className="flex items-center gap-1">
        Changes since then are lost.
        <InfoTip label="What a restore changes">
          EnvoyOS saves a copy of today’s data first. Files and messages already sent stay as they are. The app keeps
          version {app.version}, its permissions and its limits.
        </InfoTip>
      </p>
      <p className={short ? "text-warning-fg" : "text-fg-muted"}>
        Needs {format.bytes(required)} of free space.
        {free !== undefined && " You have " + format.bytes(free) + "."}
        {short && " Free more space first."}
      </p>
    </div>
  )
}

/**
 * The dialog of `choice`. The owner types the app's name, because a restore replaces its data.
 * @internal
 */
export function RestorePointDialog({ host, choice, requests, close }: {
  host: Host
  choice: RestoreChoice
  requests: HostRequests
  close: () => void
}) {
  const format = useFormat()
  const { send, disabled } = requests
  const { id, revision, slug } = choice.app
  const repair = choice.action === "repairRestore"
  const current = repair
    ? host.restores?.some((row) => row.ticket === choice.app.ticket && row.stage === "blocked")
    : !restoring(host, id) &&
      host.managed.some((row) => row.id === id && row.revision === revision && row.status === "active") &&
      host.points?.some((row) => row.id === id && row.point === choice.point.point)
  const form = useForm({
    defaultValues: { confirm: "" },
    validators: { onChange: Schema.toStandardSchemaV1(slugConfirmForm(slug)) },
    onSubmit: () => {
      if (disabled || !current) return

      const target = { slug, id, revision }
      if (repair) send({ action: "repairRestore", ...target, ticket: choice.app.ticket, confirm: slug })
      else send({ action: "restore", ...target, point: choice.point.point, confirm: slug })
      close()
    }
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="sm:w-[420px]">
        <DialogHeader>
          <DialogTitle>{repair ? "Repair the restore of " : "Restore "}{humanize(slug)}?</DialogTitle>
          <DialogDescription>
            {repair
              ? "EnvoyOS tries again, and goes back to its safety copy if the chosen point does not work."
              : "The app goes back to its data from " + whenPhrase(choice.point.at, format) + "."}
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-3">
            {!current ? <p role="alert">This changed while you were here. Close this window and look again.</p> : (
              <>
                {choice.action === "restore" && <Effects host={host} {...choice} />}
                <form.Field name="confirm">
                  {(field) => {
                    const error = fieldError(field.state.meta)

                    return (
                      <Field invalid={!!error}>
                        <FieldLabel>Type {slug} to confirm</FieldLabel>
                        <Input
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(event) => field.handleChange(event.currentTarget.value)}
                          autoComplete="off"
                          spellCheck={false}
                          autoCapitalize="none"
                        />
                        {error && <FieldError role="alert">{error}</FieldError>}
                      </Field>
                    )
                  }}
                </form.Field>
              </>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose size="md" variant="ghost">Cancel</DialogClose>
            <Button type="submit" variant={repair ? "primary" : "danger"} disabled={disabled || !current}>
              {repair ? "Try again" : "Restore"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
