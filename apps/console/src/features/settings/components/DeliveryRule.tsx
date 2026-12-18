import { channelKind, preference, rule } from "@envoyos/protocol/Notifications"
import { useMutation } from "@envoyos/react/Requests"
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
import { Input } from "@envoyos/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"
import { Switch } from "@envoyos/ui/switch"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useState } from "react"

import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { Entry } from "../../../lib/records.ts"

/** @internal */
export function time(minutes: number) {
  return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0")
}

function minutes(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
}

function ClockField({ label, value, change }: { label: string; value: string; change: (time: string) => void }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-xs text-fg-muted">{label}</legend>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1">
        {(["hour", "minute"] as const).map((part, index) => (
          <Select<string>
            key={part}
            value={value.split(":")[index]!}
            onValueChange={(next) => {
              if (next === null) return
              const parts = value.split(":")
              parts[index] = next
              change(parts.join(":"))
            }}
          >
            {index === 1 && <span aria-hidden="true">:</span>}
            <SelectTrigger aria-label={label + " " + part} className="w-full min-w-0 tabular-nums" />
            <SelectContent>
              {Array.from({ length: index === 0 ? 24 : 60 }, (_, n) => {
                const number = String(n).padStart(2, "0")
                return <SelectItem key={number} value={number}>{number}</SelectItem>
              })}
            </SelectContent>
          </Select>
        ))}
      </div>
    </fieldset>
  )
}

/** @internal */
export function DeliveryRule({ initial, quiet, apps, close, verified }: {
  initial?: Entry | undefined
  quiet: boolean
  verified: ReadonlySet<string> | undefined
  apps: Map<string, string>
  close: () => void
}) {
  const { rows, operator } = useScreen()
  const { submit, result } = useMutation(operator.command("quiet"))
  const [started, setStarted] = useState(false)
  const [error, setError] = useState("")
  const policy = Schema.is(rule)(initial?.preference) ? initial.preference : undefined
  const form = useForm({
    defaultValues: {
      app: String(initial?.app ?? "*"),
      category: initial?.category === "*" ? "" : String(initial?.category ?? ""),
      channels: policy?.channels ?? [],
      timezone: policy?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
      quiet: quiet || !!policy?.quiet,
      start: time(policy?.quiet?.start ?? 1320),
      end: time(policy?.quiet?.end ?? 480),
      digest: !!policy?.digest,
      weekday: String(policy?.digest?.weekday ?? "daily"),
      at: time(policy?.digest?.minute ?? 540),
      urgent: policy?.urgentBypass ?? false,
      limit: String(policy?.dailyLimit ?? "")
    },
    onSubmit: ({ value: v }) => {
      if (v.quiet && v.start === v.end) return setError("Choose different start and end times.")
      const row = {
        app: v.app,
        category: v.category.trim() || "*",
        rule: {
          channels: v.channels,
          timezone: v.timezone.trim(),
          urgentBypass: v.urgent,
          ...(v.quiet && { quiet: { start: minutes(v.start), end: minutes(v.end) } }),
          ...(v.digest &&
            { digest: { minute: minutes(v.at), ...(v.weekday !== "daily" && { weekday: Number(v.weekday) }) } }),
          ...(v.limit && { dailyLimit: Number(v.limit) })
        }
      }
      if (!Schema.is(rule.fields.timezone)(row.rule.timezone)) {
        return setError("Enter a time zone such as America/New_York.")
      }
      if (v.limit && (!/^\d+$/.test(v.limit) || Number(v.limit) < 1 || Number(v.limit) > 10000)) {
        return setError("Enter a limit between 1 and 10,000.")
      }
      if (!Schema.is(preference)(row)) return setError("Enter a category key or leave it blank for all categories.")
      if (!initial && rows.some((item) => item.app === row.app && item.category === row.category)) {
        return setError("This rule already exists. Edit it from the list.")
      }
      setError("")
      setStarted(true)
      submit({ row, key: crypto.randomUUID(), value: "" })
    }
  })
  useSavedChange(started && !result.waiting && result._tag === "Success", "Delivery rule saved", close)
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !result.waiting) close()
      }}
    >
      <DialogContent className="sm:w-[490px]" showClose={!result.waiting}>
        <DialogHeader>
          <DialogTitle>{quiet ? "Quiet hours" : initial ? "Edit delivery rule" : "New delivery rule"}</DialogTitle>
          <DialogDescription>
            {quiet
              ? "Quiet hours mute scheduled deliveries. Alerts still arrive in Inbox."
              : "Alerts always go to Inbox. Choose which channels get a copy."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
            <form.Subscribe selector={(s) => s.values}>
              {(v) => (
                <>
                  {!quiet && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="grid min-w-0 gap-1.5">
                        <span>Application</span>
                        <Select<string>
                          disabled={!!initial}
                          value={v.app}
                          onValueChange={(next) => next && form.setFieldValue("app", next)}
                        >
                          <SelectTrigger className="h-8 w-full" aria-label="Application">
                            <span className="truncate">{apps.get(v.app) ?? v.app}</span>
                          </SelectTrigger>
                          <SelectContent>
                            {Array.from(apps, ([id, label]) => <SelectItem key={id} value={id}>{label}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <label className="grid min-w-0 gap-1.5">
                        Category<Input
                          disabled={!!initial}
                          value={v.category}
                          placeholder="All categories"
                          onChange={(event) => form.setFieldValue("category", event.target.value)}
                        />
                      </label>
                    </div>
                  )}
                  <fieldset className="min-w-0">
                    <legend className="mb-2">Channels</legend>
                    <div className="flex flex-wrap gap-1.5">
                      {channelKind.literals.map((kind) => {
                        const enabled = v.channels.includes(kind)
                        return (
                          <Button
                            key={kind}
                            type="button"
                            size="sm"
                            aria-pressed={enabled}
                            variant={enabled ? "primary" : "secondary"}
                            className="capitalize"
                            onClick={() =>
                              form.setFieldValue(
                                "channels",
                                enabled ? v.channels.filter((k) => k !== kind) : [...v.channels, kind]
                              )}
                          >
                            {kind === "sms" ? "SMS" : kind}
                          </Button>
                        )
                      })}
                    </div>
                    {verified && v.channels.some((kind) => !verified.has(kind)) && (
                      <p role="status" className="mt-2 text-xs text-warning-fg">
                        No verified destination for{" "}
                        {v.channels.filter((kind) => !verified.has(kind)).join(", ")}. Connect a channel to receive
                        these copies.
                      </p>
                    )}
                    {!v.channels.length && (
                      <p className="mt-2 text-xs text-fg-muted">Inbox only. Scheduled deliveries stay muted.</p>
                    )}
                  </fieldset>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="grid min-w-0 gap-1.5">
                      Time zone<Input
                        value={v.timezone}
                        onChange={(event) => form.setFieldValue("timezone", event.target.value)}
                      />
                    </label>
                    <label className="grid min-w-0 gap-1.5">
                      Limit per 24 hours<Input
                        inputMode="numeric"
                        value={v.limit}
                        placeholder="Unlimited"
                        onChange={(event) => form.setFieldValue("limit", event.target.value)}
                      />
                    </label>
                    <p className="col-span-full text-xs text-fg-muted">
                      Limits apply separately to each app, category and destination.
                    </p>
                  </div>
                  <div className="grid gap-3 border-t border-hairline pt-3">
                    {!quiet && (
                      <label className="flex items-center justify-between">
                        Quiet hours<Switch
                          checked={v.quiet}
                          onCheckedChange={(checked) => form.setFieldValue("quiet", checked === true)}
                        />
                      </label>
                    )}
                    {v.quiet && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <ClockField label="From" value={v.start} change={(next) => form.setFieldValue("start", next)} />
                        <ClockField label="Until" value={v.end} change={(next) => form.setFieldValue("end", next)} />
                      </div>
                    )}
                    <label className="flex items-center justify-between">
                      Group into a digest<Switch
                        checked={v.digest}
                        onCheckedChange={(checked) => form.setFieldValue("digest", checked === true)}
                      />
                    </label>
                    {v.digest && (
                      <div className="grid items-end gap-3 sm:grid-cols-2">
                        <div className="grid gap-1.5 text-xs">
                          <span className="text-fg-muted">Frequency</span>
                          <Select<string>
                            value={v.weekday}
                            onValueChange={(next) => next && form.setFieldValue("weekday", next)}
                          >
                            <SelectTrigger className="w-full" aria-label="Frequency">
                              {days[Number(v.weekday)] ?? "Every day"}
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="daily">Every day</SelectItem>
                              {days.map((day, i) => <SelectItem key={day} value={String(i)}>{day}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                        <ClockField label="Send at" value={v.at} change={(next) => form.setFieldValue("at", next)} />
                      </div>
                    )}
                    {(v.quiet || v.digest) && (
                      <label className="flex items-center justify-between">
                        Send urgent alerts immediately<Switch
                          checked={v.urgent}
                          onCheckedChange={(checked) => form.setFieldValue("urgent", checked === true)}
                        />
                      </label>
                    )}
                  </div>
                </>
              )}
            </form.Subscribe>
            {error && <p role="alert" className="text-danger">{error}</p>}
            {started && result._tag === "Failure" && (
              <p role="alert" className="text-danger">Couldn’t save the rule. Check your session and try again.</p>
            )}
          </DialogBody>
          <DialogFooter className="flex-row justify-end border-t border-hairline pt-3 pb-4">
            <DialogClose size="md" disabled={result.waiting}>Cancel</DialogClose>
            <Button type="submit" loading={result.waiting} disabled={result.waiting}>
              {quiet ? "Set quiet hours" : "Save rule"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
