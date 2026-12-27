/**
 * The signing key both sides of a webhook share, pasted or created here.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { CopyButton } from "@envoyos/ui/copy-button"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { InfoTip } from "@envoyos/ui/info-tip"
import { Input } from "@envoyos/ui/input"
import { useState } from "react"

import { newSigningKey } from "../model/webhookForm.ts"

/**
 * A pasted key stays hidden. A created one shows with a copy button, since the other side still needs it and the
 * Console never shows it again.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WebhookKeyField({ value, error, change, blur }: {
  value: string
  error: string | undefined
  change: (value: string) => void
  blur: () => void
}) {
  const [created, setCreated] = useState("")
  const shown = created !== "" && value === created

  return (
    <Field invalid={!!error}>
      <span className="flex min-h-5 items-center gap-1">
        <FieldLabel>Signing key</FieldLabel>
        <InfoTip label="About signing keys">
          <p>Both sides use the same key, so each call can be checked. Paste the one the other side gave you.</p>
        </InfoTip>
      </span>
      <span className="flex items-center gap-2">
        <Input
          className="min-w-0 flex-1"
          type={shown ? "text" : "password"}
          placeholder="whsec_…"
          autoComplete="new-password"
          value={value}
          onBlur={blur}
          onChange={(event) => change(event.currentTarget.value)}
        />
        {shown
          ? <CopyButton type="button" variant="secondary" value={value} label="Copy" />
          : (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                const next = newSigningKey()
                setCreated(next)
                change(next)
              }}
            >
              Create one
            </Button>
          )}
      </span>
      {shown && <span className="text-xs text-fg-muted">Copy it to the other side now. It isn’t shown again.</span>}
      {error && <FieldError role="alert">{error}</FieldError>}
    </Field>
  )
}
