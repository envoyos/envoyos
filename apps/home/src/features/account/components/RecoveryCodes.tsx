/**
 * One-time recovery codes, shown once after setup, recovery or replacement.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { CheckIcon, Copy, KeyRound } from "@envoyos/ui/icons"
import { Exit } from "effect"
import { useState } from "react"

import { copyTextAtom } from "../atoms/clipboard.ts"

/**
 * The codes with Copy and the next step. Restore ends with "Sign in again", because the recovery server signs no
 * one in. Hidden while there are no codes.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecoveryCodes({ codes, signInAgain, onContinue }: {
  readonly codes: ReadonlyArray<string> | undefined
  readonly signInAgain: boolean
  readonly onContinue: () => void
}) {
  const [feedback, setFeedback] = useState<"idle" | "copied" | "failed">("idle")
  const copyText = useAtomSet(copyTextAtom, { mode: "promiseExit" })

  function copy() {
    if (!codes?.length) return

    void copyText(codes.join("\n")).then((exit) => setFeedback(Exit.isSuccess(exit) ? "copied" : "failed"))
  }

  return (
    <section id="backup" hidden={!codes}>
      <KeyRound />
      <h1>Save your recovery codes</h1>
      <ol id="codes" aria-label="Recovery codes" dir="ltr">
        {codes?.map((code) => <li key={code}>{code}</li>)}
      </ol>
      <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
        <Button type="button" variant="secondary" onClick={copy} onBlur={() => setFeedback("idle")}>
          {feedback === "copied" ? <CheckIcon /> : <Copy />}
          <span aria-live="polite">{feedback === "copied" ? "Copied" : "Copy all codes"}</span>
        </Button>
        {signInAgain ?
          <a id="continue" className="justify-center" href="/auth">Sign in again</a> :
          (
            <Button
              variant="primary"
              id="continue"
              onClick={() => {
                setFeedback("idle")
                onContinue()
              }}
            >
              Continue
            </Button>
          )}
      </div>
      {feedback === "failed" && <p role="alert">Couldn’t copy. Select the codes and copy them manually.</p>}
    </section>
  )
}
