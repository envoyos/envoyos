/**
 * One-time recovery codes, shown once after setup, recovery or replacement.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { CopyButton } from "@envoyos/ui/copy-button"
import { DownloadIcon, KeyRound } from "@envoyos/ui/icons"
import { Label } from "@envoyos/ui/label"
import { useState } from "react"

function download(codes: ReadonlyArray<string>) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(new Blob([codes.join("\n") + "\n"], { type: "text/plain" }))
  link.download = "recovery-codes.txt"
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

/**
 * The codes, how to keep them, Copy and Download, and the next step once the owner confirms they saved them.
 * Restore ends with "Sign in again", because the recovery server signs no one in. The screens load it only once
 * there are codes, so sign-in never downloads it.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecoveryCodes({ codes, signInAgain, onContinue }: {
  readonly codes: ReadonlyArray<string>
  readonly signInAgain: boolean
  readonly onContinue: () => void
}) {
  const [saved, setSaved] = useState(false)
  // The button's own "Couldn't copy" fades after a moment; this hint stays so the owner can still save the codes.
  const [copyFailed, setCopyFailed] = useState(false)

  return (
    <section id="backup">
      <KeyRound />
      <h1>Save your recovery codes</h1>
      <p>
        Each code works once. Store them somewhere safe, like a password manager or a printed copy. Anyone with a code
        can get into your workspace.
      </p>
      <ol id="codes" aria-label="Recovery codes" dir="ltr">
        {codes.map((code) => <li key={code}>{code}</li>)}
      </ol>
      <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
        <CopyButton
          variant="secondary"
          size="md"
          value={codes.join("\n")}
          label="Copy all codes"
          onCopyError={() => setCopyFailed(true)}
        />
        <Button variant="secondary" onClick={() => download(codes)}>
          <DownloadIcon />Download as text
        </Button>
      </div>
      {copyFailed && <p role="alert">Couldn’t copy. Select the codes and copy them manually.</p>}
      <Label className="flex items-center gap-2 text-left">
        <Checkbox checked={saved} onCheckedChange={(checked) => setSaved(checked === true)} />
        I saved these codes
      </Label>
      {signInAgain ?
        (
          <Button variant="primary" id="continue" disabled={!saved} onClick={() => location.assign("/auth")}>
            Sign in again
          </Button>
        ) :
        (
          <Button variant="primary" id="continue" disabled={!saved} onClick={onContinue}>
            Continue
          </Button>
        )}
    </section>
  )
}
