/**
 * Files and backups from storage keys the owner already has, for Amazon S3 or an existing Cloudflare R2 bucket.
 * @stability unstable
 * @since 0.0.1
 */
import { Disclosure } from "@envoyos/ui/collapsible"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { NumberInput } from "@envoyos/ui/number-input"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { Exit } from "effect"
import { useState } from "react"

import { stageProvider } from "./SetupAtoms.ts"
import { useSetupWrite } from "./SetupRequests.ts"
import { SecretField, StepForm, ValueField } from "./StepParts.tsx"

/**
 * The two things that need storage.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Storage = "files" | "backups"

/**
 * How many days a backup stays unless the owner says otherwise.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const defaultRetention = 30

const empty = { region: "", account: "", access: "", secret: "", files: "", backups: "" }

/**
 * How long a backup stays before the storage deletes it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Days({ value, onChange, error }: {
  readonly value: number | null
  readonly onChange: (value: number | null) => void
  readonly error?: string | undefined
}) {
  return (
    <Field invalid={!!error} className="max-w-44">
      <FieldLabel>Days</FieldLabel>
      <NumberInput min={1} max={3650} step={1} value={value} onValueChange={onChange} />
      {error && <FieldError role="alert">{error}</FieldError>}
    </Field>
  )
}

/**
 * The form for keys typed by hand. `steps` lists what the keys are for, each with a bucket of its own.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StorageKeys({ steps, onCloudflare, onConnected }: {
  readonly steps: ReadonlyArray<Storage>
  readonly onCloudflare: () => void
  readonly onConnected: () => void
}) {
  const stage = useSetupWrite(stageProvider)
  const [service, setService] = useState<"region" | "account">("region")
  const [values, setValues] = useState(empty)
  const [days, setDays] = useState<number | null>(defaultRetention)
  const [failed, setFailed] = useState<Storage>()
  const { refusal } = stage

  const set = (name: keyof typeof empty) => (value: string) => setValues((current) => ({ ...current, [name]: value }))
  const place = values[service].trim()
  const wanted = steps.filter((step) => values[step].trim())

  // One bucket at a time, so a refusal belongs to one of them.
  const send = ([step, ...rest]: ReadonlyArray<Storage>): Promise<void> => {
    setFailed(undefined)
    if (!step) return Promise.resolve(onConnected())

    return stage.submit({
      provider: step === "files" ? "r2" : "backup",
      fields: {
        bucket: values[step].trim(),
        access: values.access.trim(),
        secret: values.secret.trim(),
        [service]: place,
        ...step === "backups" && { retentionDays: String(days ?? defaultRetention) }
      }
    }).then((exit) => Exit.isFailure(exit) ? setFailed(step) : send(rest))
  }

  // Without a field of its own, a refusal belongs to the keys.
  const errorOf = (field: string) => refusal?.field === field ? refusal.text : undefined
  const named = ["bucket", "region", "account", "access"].includes(refusal?.field ?? "")

  return (
    <StepForm
      action="Connect"
      pending={stage.pending}
      ready={!!place && !!values.access.trim() && !!values.secret.trim() && wanted.length > 0}
      submit={() => send(wanted)}
    >
      <Disclosure label="Use another S3 service" open onOpenChange={onCloudflare}>
        <div className="grid gap-4 pt-1">
          <SegmentedControl
            block
            aria-label="Storage service"
            value={service}
            onValueChange={(value) => setService(value === "account" ? "account" : "region")}
          >
            <SegmentedControlItem value="region">Amazon S3</SegmentedControlItem>
            <SegmentedControlItem value="account">Cloudflare R2</SegmentedControlItem>
          </SegmentedControl>
          {service === "region"
            ? (
              <ValueField
                key="region"
                label="Region"
                placeholder="eu-central-1"
                value={values.region}
                onChange={set("region")}
                error={errorOf("region")}
              />
            )
            : (
              <ValueField
                key="account"
                label="Account ID"
                value={values.account}
                onChange={set("account")}
                error={errorOf("account")}
              />
            )}
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <SecretField
              label="Access key ID"
              value={values.access}
              onChange={set("access")}
              error={errorOf("access")}
            />
            <SecretField
              label="Secret access key"
              value={values.secret}
              onChange={set("secret")}
              error={named ? undefined : refusal?.text}
            />
            {steps.includes("files") && (
              <ValueField
                label="Bucket for files"
                value={values.files}
                onChange={set("files")}
                error={failed === "files" ? errorOf("bucket") : undefined}
              />
            )}
            {steps.includes("backups") && (
              <ValueField
                label="Bucket for backups"
                value={values.backups}
                onChange={set("backups")}
                error={failed === "backups" ? errorOf("bucket") : undefined}
              />
            )}
          </div>
          {steps.includes("backups") && (
            <Disclosure label="Keep backups for" trailing={(days ?? defaultRetention) + " days"}>
              <Days value={days} onChange={setDays} />
            </Disclosure>
          )}
        </div>
      </Disclosure>
    </StepForm>
  )
}
