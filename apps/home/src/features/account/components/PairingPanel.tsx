/**
 * Pairing a device: verify as the owner, review the request behind the code, then approve it.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { PairingRequest } from "@envoyos/protocol/IdentityDevices"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { lazy, Suspense, useRef, useState } from "react"
import { flushSync } from "react-dom"

import { approveAtom, inspectAtom } from "../atoms/identity.ts"
import { useCeremonyContext } from "../hooks/useCeremony.ts"
import { needsVerification } from "../model/failureCopy.ts"
import { PairingForm } from "../model/pairingForm.ts"
import { submitForm, TextField } from "./TextField.tsx"
import { VerifyIdentity } from "./VerifyIdentity.tsx"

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
  const { busy, run, setStatus } = useCeremonyContext()
  const inspect = useAtomSet(inspectAtom, { mode: "promiseExit" })
  const approve = useAtomSet(approveAtom, { mode: "promiseExit" })
  const [review, setReview] = useState<Review>()
  // The server refused for want of a recent sign-in. Confirming returns to the same code or review.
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
          setReverify(false)
          form.reset({ code: "" })
          onReview()
          setStatus({ text: "Review the pairing request." })
        },
        (cause) => {
          if (needsVerification(cause)) setReverify(true)
        }
      )
    }
  })

  function verified() {
    onVerified()

    setReverify(false)

    if (review) approveButton.current?.focus()
    else void form.handleSubmit()
  }

  function cancel() {
    // The code form is hidden during a review, so it has to be back before it can take focus.
    flushSync(() => setReview(undefined))
    setReverify(false)
    form.reset({ code: "" })
    setStatus({ text: "" })
    input.current?.focus()
  }

  return (
    <>
      <form
        noValidate
        hidden={!!review}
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
        <Button type="submit" variant="primary" id="inspect" disabled={busy}>Review request</Button>
      </form>
      {reverify && (
        <section aria-labelledby="pairing-verify">
          <h3 id="pairing-verify" className="text-[13px] font-medium text-ink">Confirm it’s you</h3>
          <VerifyIdentity
            id="verify-pairing"
            action="verify-pairing"
            verb="Confirm"
            expect="owner"
            passkeyFallback="Use an owner passkey to pair this device."
            onVerified={verified}
          />
        </section>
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
                  if (needsVerification(cause)) setReverify(true)
                }
              )}
          >
            Approve device
          </Button>
        </>
      )}
      {(review || reverify) && (
        <Button id="cancel-review" variant="ghost" disabled={busy} onClick={cancel}>Cancel</Button>
      )}
    </>
  )
}
