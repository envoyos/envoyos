/**
 * One-time recovery codes for live and preview accounts.
 * @stability unstable
 * @since 0.0.1
 */
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@envoyos/ui/alert-dialog"
import { Button } from "@envoyos/ui/button"
import { CheckIcon, Copy, KeyRound } from "@envoyos/ui/icons"
import { Effect } from "effect"
import { useRef, useState } from "react"

/** @internal */
export function renderRecoveryCodes(list: HTMLElement, codes: ReadonlyArray<string>) {
  list.replaceChildren(...codes.map((code) => {
    const row = document.createElement("li")
    row.textContent = code
    return row
  }))
}

/** @internal */
export function RecoveryCodes({ signInAgain }: { signInAgain: boolean }) {
  const list = useRef<HTMLOListElement>(null)
  const [feedback, setFeedback] = useState<"idle" | "copied" | "failed">("idle")

  function copy() {
    const rows = list.current?.children
    if (!rows?.length) return

    const text = Array.from(rows, (row) => row.textContent).join("\n")

    Effect.runFork(
      Effect.tryPromise(() => navigator.clipboard.writeText(text)).pipe(
        Effect.match({
          onSuccess: () => setFeedback("copied"),
          onFailure: () => setFeedback("failed")
        })
      )
    )
  }

  return (
    <section id="backup" hidden>
      <KeyRound />
      <h1>Save your recovery codes</h1>
      <ol ref={list} id="codes" aria-label="Recovery codes" dir="ltr" />
      <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
        <Button type="button" variant="secondary" onClick={copy} onBlur={() => setFeedback("idle")}>
          {feedback === "copied" ? <CheckIcon /> : <Copy />}
          <span aria-live="polite">{feedback === "copied" ? "Copied" : "Copy all codes"}</span>
        </Button>
        {signInAgain ?
          <a id="continue" className="justify-center" href="/auth">Sign in again</a> :
          <Button variant="primary" id="continue" onClick={() => setFeedback("idle")}>Continue</Button>}
      </div>
      {feedback === "failed" && <p role="alert">Couldn’t copy. Select the codes and copy them manually.</p>}
    </section>
  )
}

/** @internal */
export function ReplaceRecoveryCodes({ onReplace }: { onReplace: () => void }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger variant="secondary">
        <KeyRound />Replace recovery codes
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader icon={<KeyRound />}>
          <AlertDialogTitle>Replace recovery codes?</AlertDialogTitle>
          <AlertDialogDescription>
            Your existing codes will stop working. Save the new codes before you leave.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onReplace}>Replace codes</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
