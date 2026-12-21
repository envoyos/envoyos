/**
 * Credentials a restore suspended, resumed one service at a time after the owner reviews them.
 * @stability unstable
 * @since 0.0.1
 */
import type { ResumableService } from "@envoyos/protocol/Recovery"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Exit, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { resumeCredentials, suspendedCredentialsAtom } from "../atoms/recovery.ts"

type Service = typeof ResumableService.Type

const serviceNames = {
  agent: "Agent keys",
  approval: "Approval links",
  memory: "Agent memory",
  sync: "Sync keys",
  "tool-flow": "Tool flows",
  "tool-input": "Tool inputs",
  program: "Program keys"
} satisfies Record<Service, string>

const records = (count: number) => count + (count === 1 ? " credential" : " credentials")

/**
 * Nothing until a restore leaves a service suspended. Then one row per service with a reviewed Resume.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SuspendedCredentials() {
  const services = Option.getOrElse(AsyncResult.value(useAtomValue(suspendedCredentialsAtom)), () => [])
  const [review, setReview] = useState<{ readonly service: Service; readonly count: number }>()

  if (!services.length) return null

  return (
    <section aria-label="Suspended credentials" className="grid gap-3 rounded-lg border border-hairline p-4 text-sm">
      <h3 className="font-medium">Suspended after restore</h3>
      <p className="text-fg-muted">
        A restore suspends every credential, because any of them could have been revoked after the backup. Resume a
        service once you have checked that its credentials are still yours to use.
      </p>
      <ul className="divide-y divide-hairline rounded-lg border border-hairline">
        {services.map(({ service, suspended }) => (
          <li key={service} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <span className="grid gap-0.5">
              <span className="font-medium">{serviceNames[service]}</span>
              <span className="text-xs text-fg-muted">{records(suspended)} suspended</span>
            </span>
            <Button variant="secondary" onClick={() => setReview({ service, count: suspended })}>Resume</Button>
          </li>
        ))}
      </ul>
      {review && <ResumeService {...review} close={() => setReview(undefined)} />}
    </section>
  )
}

function ResumeService({ service, count, close }: { service: Service; count: number; close: () => void }) {
  const resume = useWrite(resumeCredentials(service))

  return (
    <Confirm
      title={"Resume " + serviceNames[service].toLowerCase() + "?"}
      action="Resume"
      danger={false}
      pending={resume.pending}
      failure={resume.failure &&
        (resume.failure._tag === "Conflict"
          ? "The suspended credentials changed since you opened this. Close it and review them again."
          : failureMessage(resume.result))}
      onCancel={close}
      onConfirm={() =>
        void resume.submit(count).then((exit) => {
          if (Exit.isSuccess(exit)) close()
        })}
    >
      <p>
        This resumes {records(count)} of the <code>{service}</code> service. Other services stay suspended.
      </p>
    </Confirm>
  )
}
