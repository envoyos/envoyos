/**
 * Walk the owner through the checks that remain after owner setup.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent } from "@envoyos/protocol/Agent"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { hostQuery } from "../../platform/atoms/installations.ts"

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

/** @internal */
export function FirstRun(props: Backup) {
  const { operator } = useScreen()
  const [open, setOpen] = useState(false)

  if (!open) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-4 py-3">
        <span className="text-sm">Finish setting up this installation</span>
        <Button type="button" variant="ghost" onClick={() => setOpen(true)}>Open setup guide</Button>
      </div>
    )
  }

  const Steps = operator.preview ? Guide : HostGuide
  return <Steps {...props} close={() => setOpen(false)} />
}

function HostGuide(props: GuideProps) {
  const report = useAtomValue(hostQuery)

  if (report._tag === "Initial") return <p role="status" className="p-4">Checking the installation…</p>

  return <Guide {...props} host={report._tag === "Success" ? report.value : null} />
}

function Guide({ destination, verified, close, host }: GuideProps & { host?: typeof Agent.Type | null }) {
  const { href } = useScreen()
  const [step, setStep] = useState(0)
  const [manual, setManual] = useState(false)
  const dokploy = host?.setup ? host.setup.method === "dokploy" : manual

  return (
    <section className="grid gap-3 border-t border-hairline p-4" aria-label="Installation guide">
      <div aria-live="polite">
        <p className="text-xs text-fg-muted">Step {step + 1} of {steps.length}</p>
        <h3 className="mt-1 font-medium">{steps[step]}</h3>
      </div>
      <div className="grid max-w-prose gap-2 text-sm">
        {step === 0 && (
          <>
            {host?.setup ?
              (
                <p className="break-words">
                  {dokploy ? "Dokploy" : "Portable CLI"} · {host.setup.routing === "wildcard"
                    ? "Check the wildcard and route the bare domain separately if listed."
                    : "Route each name separately."} {host.setup.hosts.join(", ")}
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
                  "Last generated " + new Date(host.kit.savedAt).toLocaleString() + ". Check your off-host copy."}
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
                ? "Only local protection is confirmed. Configure a separate bucket in Services and verify the off-site copy."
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
            <a className="underline" href={href("services")}>Review infrastructure</a> when you need them.
          </p>
        )}
        {step === 4 && (
          <p>
            Open <a className="underline" href={href("applications")}>Applications</a>{" "}
            and review a signed release. Check its publisher, address and permissions before approving. You can skip the
            Tide extension and add it later. After installation, refresh your kit and backup.
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="ghost" onClick={close}>Close</Button>
        {step > 0 && <Button type="button" variant="ghost" onClick={() => setStep(step - 1)}>Back</Button>}
        <Button type="button" onClick={() => step === steps.length - 1 ? close() : setStep(step + 1)}>
          {step === steps.length - 1 ? "Finish" : "Next"}
        </Button>
      </div>
    </section>
  )
}
