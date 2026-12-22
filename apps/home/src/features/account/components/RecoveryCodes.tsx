/**
 * One-time recovery codes, shown once after setup, recovery or replacement.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { CopyButton } from "@envoyos/ui/copy-button"
import { KeyRound } from "@envoyos/ui/icons"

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
  return (
    <section id="backup" hidden={!codes}>
      <KeyRound />
      <h1>Save your recovery codes</h1>
      <ol id="codes" aria-label="Recovery codes" dir="ltr">
        {codes?.map((code) => <li key={code}>{code}</li>)}
      </ol>
      <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
        <CopyButton variant="secondary" size="md" value={codes?.join("\n") ?? ""} label="Copy all codes" />
        {signInAgain ?
          <a id="continue" className="justify-center" href="/auth">Sign in again</a> :
          (
            <Button variant="primary" id="continue" onClick={onContinue}>
              Continue
            </Button>
          )}
      </div>
    </section>
  )
}
