/**
 * Walk the owner through the checks that remain after owner setup.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent } from "@envoyos/protocol/Agent"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { Skeleton } from "@envoyos/ui/skeleton"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { hostStatusAtom } from "../../platform/atoms/host.ts"

const steps = [
  "Confirm your address",
  "Save a recovery kit",
  "Check your backups",
  "Choose optional services",
  "Install your first app"
]

type Backup = {
  destination: "local" | "remote" | "unknown"
  verified: boolean
}

type GuideProps = Backup & { close: () => void }

/**
 * A button that opens the setup guide for the checks left after owner setup. The backup state picks the backup step.
 * @internal
 */
export function FirstRun(props: Backup) {
  const [open, setOpen] = useState(false)

  if (!open) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <h2 className="font-medium">Finish setting up your workspace</h2>
        <Button type="button" variant="ghost" onClick={() => setOpen(true)}>Open setup guide</Button>
      </div>
    )
  }

  return <HostGuide {...props} close={() => setOpen(false)} />
}

function HostGuide(props: GuideProps) {
  const report = useAtomValue(hostStatusAtom)

  if (report._tag === "Initial") {
    return (
      <Skeleton loading label="Checking the installation">
        <Guide {...props} />
      </Skeleton>
    )
  }

  return <Guide {...props} host={report._tag === "Success" ? report.value : null} />
}

function Guide({ destination, verified, close, host }: GuideProps & { host?: typeof Agent.Type | null }) {
  const format = useFormat()
  const { href } = useScreen()
  const [step, setStep] = useState(0)
  const [manual, setManual] = useState(false)

  const dokploy = host?.setup ? host.setup.method === "dokploy" : manual

  return (
    <section className="grid gap-3 p-4" aria-label="Installation guide">
      <div aria-live="polite">
        <p className="text-xs text-fg-muted">Step {step + 1} of {steps.length}</p>
        <h3 className="mt-1 font-medium">{steps[step]}</h3>
      </div>
      <div className="grid min-h-44 max-w-prose content-start gap-2 text-sm">
        {step === 0 && (
          <>
            {host?.setup ?
              (
                <p className="break-words">
                  {host.setup.routing === "wildcard"
                    ? "Check the wildcard record. Add a separate record for the root domain if listed."
                    : "Add a DNS record for each domain."}
                  <span className="mt-1 block font-mono text-xs wrap-anywhere">{host.setup.hosts.join(", ")}</span>
                </p>
              ) :
              (
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={manual} onChange={(event) => setManual(event.target.checked)} />
                  I installed through Dokploy
                </label>
              )}
            <p>
              Run the HTTPS check from your project directory. Sign in to Home in a second browser with your password or
              passkey before closing this session.
            </p>
            <code className="break-all rounded-md bg-field p-2">
              {dokploy ? "docker compose exec -T agent node /opt/agent.mjs setup" : "envoyos setup"}
            </code>
          </>
        )}
        {step === 1 && (
          <>
            {host?.kit && (
              <p>
                {host.kit.required ?
                  "Generate a new kit for this configuration." :
                  "Last generated " + format.when(host.kit.savedAt, Date.now()) + ". Check your off-host copy."}
              </p>
            )}
            <p>
              In Backups, choose Create kit. Keep the download off this host and store its passphrase separately. Choose
              Verify saved kit and open the file to confirm it works.
            </p>
            <a className="underline" href={href("backups")} target="_blank" rel="noreferrer">
              Open Backups
            </a>
          </>
        )}
        {step === 2 && (
          <>
            <p>
              {destination === "local"
                ? "Backups stay on this host. Add a bucket in Services to keep a copy off site."
                : destination === "remote"
                ? "Backups include S3-compatible storage. Check the last verified copy."
                : "Check the backup destination on your host."}
            </p>
            <p>
              Choose Back up now, then Test recovery. Check that the snapshot, file copies and isolated restore pass.
            </p>
            <a className="underline" href={href("backups")} target="_blank" rel="noreferrer">
              {verified ? "Review the latest successful restore" : "Check pending backups and restore tests"}
            </a>
          </>
        )}
        {step === 3 && (
          <p>
            Cache, search, AI, Telegram and monitoring are optional. Set up storage before installing apps that need it.
            {" "}
            <a className="underline" href={href("services")}>Review services</a> when you need them.
          </p>
        )}
        {step === 4 && (
          <p>
            Open <a className="underline" href={href("applications")}>Applications</a>{" "}
            and install an app from the catalog, or import a signed release. Check the permissions first. After
            installation, save a new recovery kit and run a backup.
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" className="mr-auto" variant="ghost" onClick={close}>Close</Button>
        {step > 0 && <Button type="button" variant="ghost" onClick={() => setStep(step - 1)}>Back</Button>}
        <Button
          type="button"
          className="min-w-16"
          onClick={() => step === steps.length - 1 ? close() : setStep(step + 1)}
        >
          {step === steps.length - 1 ? "Finish" : "Next"}
        </Button>
      </div>
    </section>
  )
}
