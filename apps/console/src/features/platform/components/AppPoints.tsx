/**
 * Confirm the scope and interruption before touching a managed database.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent, Managed, Request } from "@envoyos/protocol/Agent"
import { type Point, restoreBytes, type RestoreReceipt } from "@envoyos/protocol/AppPoints"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import type { Format } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import { applicationAtom } from "../atoms/applications.ts"
import { restoring } from "../model/installation.ts"
import { slugConfirmForm } from "../model/slugConfirmForm.ts"
import { RestoreStatus } from "./RestoreStatus.tsx"

type Props = { host: typeof Agent.Type; disabled: boolean; send: (request: typeof Request.Type) => void }
type Selection =
  | { action: "snapshot"; app: typeof Managed.Type }
  | { action: "restore"; app: typeof Managed.Type; point: typeof Point.Type }
  | { action: "repairRestore"; app: typeof RestoreReceipt.Type }

const reasons = { manual: "Manual", update: "Before update", safety: "Before restore" }

function describe(point: typeof Point.Type, format: Format, now: number) {
  return reasons[point.reason] + " (" + format.when(point.at, now) + ", version " + point.version + ", " +
    format.bytes(point.bytes) + ")"
}

function Preview({ host, app, point }: Pick<Props, "host"> & Extract<Selection, { action: "restore" }>) {
  const format = useFormat()
  const installed = Option.getOrUndefined(AsyncResult.value(useAtomValue(applicationAtom(app.slug))))?.installation
  const limits = host.diagnostics?.apps.find((item) => item.id === app.id)?.limits
  const required = restoreBytes(app.databaseBytes, point.bytes)
  const free = host.diagnostics && host.diagnostics.capacity.freeDiskMiB * 1048576

  return (
    <>
      <strong>{describe(point, format, Date.now())}</strong>
      <p>
        EnvoyOS saves a safety copy, then replaces this app’s database and settings. Later changes will disappear.
        External files and delivered messages stay unchanged.
      </p>
      <div className="grid gap-1 rounded-lg border border-hairline p-3">
        <p>Allow {format.bytes(required)} of free space.</p>
        {free !== undefined && (
          <p className={free < required ? "text-warning-fg" : "text-fg-muted"}>
            {format.bytes(free)} free at the last host check.
            {free < required && " Free more space before restoring."}
          </p>
        )}
        <p>Keeping version {app.version}, current permissions and limits.</p>
        {installed && installed.id === app.id && installed.revision === app.revision && (
          <p className="break-words">
            <span className="block font-medium">Permissions</span>
            {installed.grants.join(", ") || "None"}
          </p>
        )}
        {limits && (
          <p>
            {format.number(limits.cpu)} CPU, {format.bytes(limits.memoryMiB * 1048576)} RAM,{" "}
            {format.number(limits.connections)} connections
          </p>
        )}
      </div>
      <p>
        EnvoyOS checks timers and previous deliveries before resuming jobs. You may need to review uncertain sends or
        missing files.
      </p>
    </>
  )
}

function PointDialog({ host, disabled, send, selection, close }: Props & { selection: Selection; close: () => void }) {
  const { id, revision, slug } = selection.app
  const repair = selection.action === "repairRestore"
  const snapshot = selection.action === "snapshot"
  const current = repair
    ? host.restores?.some((row) => row.ticket === selection.app.ticket && row.stage === "blocked")
    : !restoring(host, id) &&
      host.managed.some((row) =>
        !row.static && row.id === id && row.revision === revision && row.status === "active"
      ) &&
      (snapshot || host.points?.some((row) => row.id === id && row.point === selection.point.point))
  const form = useForm({
    defaultValues: { confirm: "" },
    validators: snapshot ? {} : { onChange: Schema.toStandardSchemaV1(slugConfirmForm(slug)) },
    onSubmit: () => {
      if (disabled || !current) return

      const target = { slug, id, revision }
      if (repair) send({ action: "repairRestore", ...target, ticket: selection.app.ticket, confirm: slug })
      else if (snapshot) send({ action: "snapshot", ...target })
      else send({ action: "restore", ...target, point: selection.point.point, confirm: slug })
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {repair ? "Repair recovery for" : snapshot ? "Create recovery point for" : "Restore"} {slug}
          </DialogTitle>
          <DialogDescription>
            {repair
              ? "Resume the interrupted restore. The host checks whether the selected point or the safety copy can be activated."
              : "This pauses only " + slug + " while PostgreSQL copies and checks its database."}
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
          <DialogBody className="grid grid-cols-1 gap-3 text-sm">
            {!current ?
              <p role="alert">Recovery information changed. Close this window and review the latest status.</p> :
              (
                <>
                  {selection.action === "restore" && <Preview host={host} {...selection} />}
                  {repair && <p className="break-all">Operation {selection.app.ticket}</p>}
                  {!snapshot && (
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
                  )}
                </>
              )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
            <Button type="submit" disabled={disabled || !current}>
              {repair ? "Retry recovery" : snapshot ? "Create point" : "Restore application"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Recovery points of the managed apps, with create, restore and repair dialogs.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppPoints({ host, send, disabled }: Props) {
  const format = useFormat()
  const [selection, choose] = useState<Selection>()
  const now = Date.now()
  const active = host.managed.filter((app) => !app.static && app.status === "active")

  return (
    <>
      {host.restores?.map((receipt) => (
        <RestoreStatus
          key={receipt.ticket}
          receipt={receipt}
          disabled={disabled}
          repair={() => choose({ action: "repairRestore", app: receipt })}
        />
      ))}
      {active.length > 0 && host.points && (
        <details className="border-t border-hairline pt-3">
          <summary className="cursor-pointer">Application recovery points</summary>
          <p className="my-2 text-xs text-fg-muted">
            This server keeps two manual points, two pre-update points and a safety copy per app. Back up external files
            separately.
          </p>
          {active.map((app) => {
            const locked = disabled || restoring(host, app.id)

            return (
              <section key={app.id} className="grid gap-2 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{humanize(app.slug)}</strong>
                  <Button
                    size="sm"
                    disabled={locked}
                    variant="secondary"
                    onClick={() => choose({ action: "snapshot", app })}
                  >
                    Create point
                  </Button>
                </div>
                {host.points?.filter((point) => point.id === app.id).map((point) => (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs" key={point.point}>
                    <span>{describe(point, format, now)}</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={locked}
                      onClick={() => choose({ action: "restore", app, point })}
                    >
                      Restore
                    </Button>
                  </div>
                ))}
              </section>
            )
          })}
        </details>
      )}
      {selection && (
        <PointDialog
          host={host}
          send={send}
          disabled={disabled}
          selection={selection}
          close={() => choose(undefined)}
        />
      )}
    </>
  )
}
