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
import { Cause, Option, Predicate, Schema } from "effect"
import { lazy, Suspense, useRef, useState } from "react"

import { approveAtom, inspectAtom, passkeyAtom } from "../atoms/identity.ts"
import { useCeremonyContext } from "../hooks/useCeremony.ts"
import { passwordRefused } from "../model/failureCopy.ts"
import { PairingForm } from "../model/pairingForm.ts"
import { PasswordForm } from "./PasswordForm.tsx"
import { submitForm, TextField } from "./TextField.tsx"

// A request opens for review only after a code checks out, so the review loads then.
const PairingReview = lazy(() => import("./PairingReview.tsx").then((module) => ({ default: module.PairingReview })))

interface Review {
  readonly code: string
  readonly request: typeof PairingRequest.Type
}

/**
 * The pairing panel's content. `onVerified` runs after the owner verifies here; the code they typed stays.
 * `onReview` runs once a request opens for review, and the code field is cleared then.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function PairingPanel({ onVerified, onReview }: {
  readonly onVerified: () => void
  readonly onReview: () => void
}) {
  const { busy, run, passkeys, setStatus } = useCeremonyContext()
  const passkey = useAtomSet(passkeyAtom, { mode: "promiseExit" })
  const inspect = useAtomSet(inspectAtom, { mode: "promiseExit" })
  const approve = useAtomSet(approveAtom, { mode: "promiseExit" })
  const [review, setReview] = useState<Review>()
  // The verification can lapse while the owner reads the review. Verifying again returns to the same review.
  const [reverify, setReverify] = useState(false)
  const approveButton = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const form = useForm({
    defaultValues: { code: "" },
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
          setStatus({ text: "Review the pairing request." })
        }
      )
    }
  })

  function verified() {
    onVerified()

    if (!reverify) return input.current?.focus()

    setReverify(false)
    approveButton.current?.focus()
  }

  function cancel() {
    setReview(undefined)
    setReverify(false)
    form.reset({ code: "" })
    setStatus({ text: "" })
    input.current?.focus()
  }

  return (
    <>
      <form
        noValidate
        className="grid gap-2.5 text-left"
        onSubmit={(event) => submitForm(event, () => form.handleSubmit())}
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
      {(!review || reverify) && (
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
          <Suspense fallback={null}>
            <PairingReview code={review.code} environment={location.host} request={review.request} />
          </Suspense>
          <Button
            ref={approveButton}
            variant="primary"
            id="approve"
            disabled={busy || reverify}
            onClick={() =>
              run(
                () => approve(review.code),
                "Could not approve this device. Verify your identity and review the pairing again.",
                () => {
                  setReview(undefined)
                  form.reset({ code: "" })
                  setStatus({ text: "Device approved." })
                },
                (cause) => {
                  if (
                    Cause.findErrorOption(cause).pipe(
                      Option.exists((error) => Predicate.isTagged(error, "FreshSignInRequired"))
                    )
                  ) {
                    setReverify(true)
                  }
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
