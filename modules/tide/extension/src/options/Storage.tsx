import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@envoyos/tide-ui/alert-dialog"
import { Button } from "@envoyos/tide-ui/button"
import { Field, FieldLabel } from "@envoyos/tide-ui/field"
import { NativeSelect, NativeSelectOption } from "@envoyos/tide-ui/native-select"
import { Trash2Icon } from "lucide-react"
import { type ChangeEvent, useCallback, useState } from "react"
import { ask } from "../shared/Messages.ts"
import type { KeepLocal, Settings } from "../shared/Settings.ts"
import type { Status } from "../shared/Status.ts"
import { sizeOf } from "../shared/Wording.ts"
import { Section, SettingSwitch, SwitchRow } from "./Section.tsx"

const KEEP: ReadonlyArray<{ readonly value: KeepLocal; readonly label: string }> = [
  { value: "off", label: "Don't keep" },
  { value: "1d", label: "1 day" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" }
]

const CLEAR_ICON = <Trash2Icon />

const isKeepLocal = (value: string): value is KeepLocal => KEEP.some((keep) => keep.value === value)

/** Offline mode, how long captures stay on this computer, and what they take up. */
export function Storage({
  settings,
  status,
  onChange,
  onStatus
}: {
  readonly settings: Settings
  readonly status: Status
  readonly onChange: (changes: Partial<Settings>) => void
  readonly onStatus: (status: Status) => void
}) {
  const [confirming, setConfirming] = useState(false)

  const keep = useCallback((event: ChangeEvent<HTMLSelectElement>) => {
    if (isKeepLocal(event.target.value)) onChange({ keepLocal: event.target.value })
  }, [onChange])

  const confirm = useCallback(() => setConfirming(true), [])
  const clear = useCallback(() => ask({ type: "clear" }).then(onStatus), [onStatus])

  return (
    <Section title="On this computer">
      <SwitchRow label="Offline" detail="Upload nothing. Keep every capture here until cleared.">
        <SettingSwitch settings={settings} name="offline" onChange={onChange} />
      </SwitchRow>
      <Field>
        <FieldLabel>Keep captures here</FieldLabel>
        <NativeSelect value={settings.keepLocal} onChange={keep} disabled={settings.offline}>
          {KEEP.map((option) => (
            <NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm">
          {status.kept.records.toLocaleString()} captures,{" "}
          <span className="text-fg-muted">{sizeOf(status.kept.bytes)}</span>
        </p>
        <Button
          variant="danger-soft"
          size="sm"
          disabled={status.kept.records === 0}
          onClick={confirm}
        >
          Clear
        </Button>
      </div>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader icon={CLEAR_ICON}>
            <AlertDialogTitle>Clear captures kept here?</AlertDialogTitle>
            <AlertDialogDescription>
              {status.kept.records.toLocaleString()}{" "}
              captures go from this computer. What already uploaded stays in tide.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={clear}>Clear</AlertDialogAction>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  )
}
