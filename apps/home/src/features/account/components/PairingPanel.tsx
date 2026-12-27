/**
 * Pairing a device: review the request behind the code, then approve it.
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
import { useSignInFirst } from "../hooks/useSignInFirst.ts"
import { PairingForm } from "../model/pairingForm.ts"
import { OwnerSignIn } from "./OwnerSignIn.tsx"
import { submitForm, TextField } from "./TextField.tsx"

// A request opens for review only after a code checks out, so the review loads then.
const PairingReview = lazy(() => import("./PairingReview.tsx").then((module) => ({ default: module.PairingReview })))

interface Review {
  readonly code: string
  readonly request: typeof PairingRequest.Type
}

/**
 * The pairing panel's content. `onSignedIn` runs after the owner signs in here; the code they typed stays.
 * `onReview` runs once a request opens for review, and the code field is cleared then.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function PairingPanel({ onSignedIn, onReview }: {
  readonly onSignedIn: () => void
  readonly onReview: () => void
}) {
  const { busy, run, setStatus } = useCeremonyContext()
  const signIn = useSignInFirst()
  const inspect = useAtomSet(inspectAtom, { mode: "promiseExit" })
  const approve = useAtomSet(approveAtom, { mode: "promiseExit" })
  const [review, setReview] = useState<Review>()
  const approveButton = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const form = useForm({
    defaultValues: { code: "" },
    validators: { onChange: Schema.toStandardSchemaV1(PairingForm) },
    onSubmit: ({ value }) => {
      const code = value.code.trim().toUpperCase()

      run(
        () => inspect(code),
        "Check the pairing code and try again.",
        (request) => {
          setReview({ code, request })
          form.reset({ code: "" })
          onReview()
          setStatus({ text: "Review the pairing request." })
        },
        signIn.refused
      )
    }
  })

  function signedIn() {
    signIn.done()
    onSignedIn()

    if (review) approveButton.current?.focus()
    else void form.handleSubmit()
  }

  function cancel() {
    // The code form is hidden during a review, so it has to be back before it can take focus.
    flushSync(() => setReview(undefined))
    signIn.done()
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
      {signIn.needed && <OwnerSignIn onSignedIn={signedIn} />}
      {review && (
        <>
          <Suspense fallback={null}>
            <PairingReview code={review.code} environment={location.host} request={review.request} />
          </Suspense>
          <Button
            ref={approveButton}
            variant="primary"
            id="approve"
            disabled={busy}
            onClick={() =>
              run(
                () => approve(review.code),
                "Couldn’t approve this device. Review the pairing again.",
                () => {
                  setReview(undefined)
                  form.reset({ code: "" })
                  setStatus({ text: "Device approved." })
                },
                signIn.refused
              )}
          >
            Approve device
          </Button>
        </>
      )}
      {(review || signIn.needed) && (
        <Button id="cancel-review" variant="ghost" disabled={busy} onClick={cancel}>Cancel</Button>
      )}
    </>
  )
}
