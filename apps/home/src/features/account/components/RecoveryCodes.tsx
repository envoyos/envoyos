/**
 * One-time recovery codes, shown once after setup, recovery or replacement.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { CopyButton } from "@envoyos/ui/copy-button"
import { DownloadIcon, KeyRound } from "@envoyos/ui/icons"
import { useState } from "react"

function download(codes: ReadonlyArray<string>) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(new Blob([codes.join("\n") + "\n"], { type: "text/plain" }))
  link.download = "recovery-codes.txt"
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

/**
 * The codes with their copy and download buttons. A screen puts its own heading and its own way on around them.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecoveryCodeList({ codes }: { readonly codes: ReadonlyArray<string> }) {
  // The button's own "Couldn't copy" fades after a moment; this hint stays so the owner can still save the codes.
  const [copyFailed, setCopyFailed] = useState(false)

  return (
    <>
      <ol
        id="codes"
        aria-label="Recovery codes"
        dir="ltr"
        className="my-2 min-w-0 divide-y divide-hairline overflow-x-auto rounded-xl border border-hairline bg-field px-3 text-center font-mono text-[11px] leading-5 select-all sm:px-4 sm:text-[13px]"
      >
        {codes.map((code) => <li key={code} className="py-2 break-all tabular-nums">{code}</li>)}
      </ol>
      <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
        <CopyButton
          variant="secondary"
          size="lg"
          value={codes.join("\n")}
          label="Copy all codes"
          onCopyError={() => setCopyFailed(true)}
        />
        <Button variant="secondary" size="lg" onClick={() => download(codes)}>
          <DownloadIcon />Download as text
        </Button>
      </div>
      {copyFailed && <p role="alert">Couldn’t copy. Select the codes and copy them manually.</p>}
    </>
  )
}

/**
 * The codes, how to keep them, Copy and Download, and the next step.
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
  return (
    <section id="backup">
      <KeyRound />
      <h1>Save your recovery codes</h1>
      <p>
        Each code works once. Store them somewhere safe, like a password manager or a printed copy. Anyone with a code
        can get into your workspace.
      </p>
      <RecoveryCodeList codes={codes} />
      {signInAgain ?
        (
          <Button variant="primary" id="continue" onClick={() => location.assign("/auth")}>
            Sign in again
          </Button>
        ) :
        (
          <Button variant="primary" id="continue" onClick={onContinue}>
            Continue
          </Button>
        )}
    </section>
  )
}
