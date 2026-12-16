/**
 * Walk the owner through the checks that remain after passkey enrollment.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"

const steps = ["Confirm your address", "Save a recovery kit", "Check your backups", "Choose optional services"]

/** @internal */
export function FirstRun({ destination, verified }: {
  destination: "local" | "remote" | "unknown"
  verified: boolean
}) {
  const { href } = useScreen()
  const [step, setStep] = useState<number>()
  const [dokploy, setDokploy] = useState(false)

  if (step === undefined) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-4 py-3">
        <span className="text-sm">Finish setting up this installation</span>
        <Button type="button" variant="ghost" onClick={() => setStep(0)}>Open setup guide</Button>
      </div>
    )
  }

  return (
    <section className="grid gap-3 border-t border-hairline p-4" aria-label="Installation guide">
      <div aria-live="polite">
        <p className="text-xs text-fg-muted">Step {step + 1} of {steps.length}</p>
        <h3 className="mt-1 font-medium">{steps[step]}</h3>
      </div>
      <div className="grid max-w-prose gap-2 text-sm">
        {step === 0 && (
          <p>
            Check that {window.location.hostname}{" "}
            is the permanent Console address. Open Home and test signing in with your passkey before closing this
            session.
          </p>
        )}
        {step === 1 && (
          <>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={dokploy} onChange={(event) => setDokploy(event.target.checked)} />
              I installed through Dokploy
            </label>
            <p>
              {dokploy
                ? "Run this in the Compose project directory on the host. Save the entire encrypted block to a private file."
                : "Run this in your private installation directory. Copy the encrypted file from backups to a different device."}
            </p>
            <code className="break-all rounded-md bg-field p-2">
              {dokploy ? "docker compose run --rm --no-deps keys kit" : "envoyos kit"}
            </code>
            <p>Store the passphrase separately. Save your provider settings and files too.</p>
          </>
        )}
        {step === 2 && (
          <>
            <p>
              {destination === "local"
                ? "Backups are on this host. Copy them off the server or configure a separate S3 or R2 bucket."
                : destination === "remote"
                ? "Backups go to S3-compatible storage."
                : "Check the backup destination on your host."}
            </p>
            <a className="underline" href={href("backups")} target="_blank" rel="noreferrer">
              {verified ? "Review the latest successful restore" : "Check pending backups and restore tests"}
            </a>
          </>
        )}
        {step === 3 && (
          <p>
            Storage, Telegram, AI and monitoring can wait.{" "}
            <a className="underline" href={href("services")}>Review infrastructure</a> when you need them.
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="ghost" onClick={() => setStep(undefined)}>Close</Button>
        {step > 0 && <Button type="button" variant="ghost" onClick={() => setStep(step - 1)}>Back</Button>}
        <Button type="button" onClick={() => setStep(step === steps.length - 1 ? undefined : step + 1)}>
          {step === steps.length - 1 ? "Finish" : "Next"}
        </Button>
      </div>
    </section>
  )
}
