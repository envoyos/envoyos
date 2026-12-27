/**
 * Credentials a restore suspended, resumed one service at a time after the owner reviews them.
 * @stability unstable
 * @since 0.0.1
 */
import type { ResumableService } from "@envoyos/protocol/Recovery"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { KeyRoundIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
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
    <SettingsList
      aria-label="Suspended credentials"
      title="Turned off after the restore"
      description="Some of these may have been revoked since the backup. Turn on only what you still use."
    >
      {services.map(({ service, suspended }) => (
        <SettingsRow
          key={service}
          role="group"
          aria-label={serviceNames[service]}
          icon={<KeyRoundIcon />}
          title={serviceNames[service]}
          hint={records(suspended) + " suspended"}
        >
          <Button variant="secondary" onClick={() => setReview({ service, count: suspended })}>Resume</Button>
        </SettingsRow>
      ))}
      {review && <ResumeService {...review} close={() => setReview(undefined)} />}
    </SettingsList>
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
          ? "These credentials changed since you opened this. Close it and look again."
          : failureMessage(resume.result))}
      onCancel={close}
      onConfirm={() =>
        void resume.submit(count).then((exit) => {
          if (Exit.isSuccess(exit)) close()
        })}
    >
      <p>
        {count === 1 ? "1 credential works" : count + " credentials work"} again. The other services stay suspended.
      </p>
    </Confirm>
  )
}
