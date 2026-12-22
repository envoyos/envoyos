/**
 * Pairing a device: verify as the owner, review the request behind the code, then approve it.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { PairingRequest } from "@envoyos/protocol/IdentityDevices"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Fingerprint } from "@envoyos/ui/icons"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useRef, useState } from "react"

import { approveAtom, inspectAtom, passkeyAtom } from "../atoms/identity.ts"
import { useCeremonyContext } from "../hooks/useCeremony.ts"
import { passwordRefused } from "../model/failureCopy.ts"
import { PairingForm } from "../model/pairingForm.ts"
import { PairingReview } from "./PairingReview.tsx"
import { PasswordForm } from "./PasswordForm.tsx"
import { TextField } from "./TextField.tsx"

/**
 * A pairing request under review.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Review {
  readonly code: string
  readonly request: typeof PairingRequest.Type
}

/**
 * The pairing panel's content. `onVerified` runs after the owner verifies here; the code they typed stays.
 * `onReview` runs once a request opens for review, and the code field is cleared then. `initialReview` opens a
 * request under review.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function PairingPanel({ onVerified, onReview, initialReview }: {
  readonly onVerified: () => void
  readonly onReview: () => void
  readonly initialReview?: Review | undefined
}) {
  const { busy, run, passkeys, setStatus } = useCeremonyContext()
  const passkey = useAtomSet(passkeyAtom, { mode: "promiseExit" })
  const inspect = useAtomSet(inspectAtom, { mode: "promiseExit" })
  const approve = useAtomSet(approveAtom, { mode: "promiseExit" })
  const [review, setReview] = useState(initialReview)
  const input = useRef<HTMLInputElement>(null)
  const form = useForm({
    defaultValues: { code: initialReview?.code ?? "" },
    validators: { onChange: Schema.toStandardSchemaV1(PairingForm) },
    onSubmit: ({ value }) => {
      const code = value.code.trim().toUpperCase()

      run(
        () => inspect(code),
        "Check the pairing code and verify your identity before trying again.",
        (request) => {
          setReview({ code, request })
          form.reset({ code: "" })
          onReview()
          setStatus({ text: "Approve only if you requested this pairing." })
        }
      )
    }
  })

  function verified() {
    onVerified()
    input.current?.focus()
  }

  function cancel() {
    setReview(undefined)
    form.reset({ code: "" })
    setStatus({ text: "" })
    input.current?.focus()
  }

  return (
    <>
      <form
        noValidate
        className="grid gap-2.5 text-left"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <form.Field name="code">
          {(field) => (
            <TextField
              field={field}
              ref={input}
              label="Pairing code"
              id="pairing"
              autoComplete="off"
              placeholder="XXXX-XXXX-XXXX-XXXX"
            />
          )}
        </form.Field>
        {!review && <Button type="submit" variant="primary" id="inspect" disabled={busy}>Review request</Button>}
      </form>
      {!review && (
        <>
          <PasswordForm
            action="verify-pairing"
            label="Verify with password"
            expect="owner"
            fallback={passwordRefused}
            onSignedIn={verified}
          />
          {passkeys && (
            <Button
              variant="secondary"
              id="verify-pairing"
              disabled={busy}
              onClick={() =>
                run(
                  () => passkey({ mode: "login", expect: "owner" }),
                  "Verify with an owner passkey to pair this device.",
                  verified
                )}
            >
              <Fingerprint />Verify with passkey
            </Button>
          )}
        </>
      )}
      {review && (
        <>
          <PairingReview code={review.code} environment={location.host} request={review.request} />
          <Button
            variant="primary"
            id="approve"
            disabled={busy}
            onClick={() =>
              run(
                () => approve(review.code),
                "Could not approve this device. Verify your identity and review the pairing again.",
                () => {
                  setReview(undefined)
                  form.reset({ code: "" })
                  setStatus({ text: "Device approved." })
                }
              )}
          >
            Approve device
          </Button>
        </>
      )}
      <Button id="cancel-review" variant="ghost" disabled={busy} onClick={cancel}>Cancel</Button>
    </>
  )
}
