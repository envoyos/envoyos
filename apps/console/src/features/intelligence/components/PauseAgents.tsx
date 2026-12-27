/**
 * Pause and resume agents, for one app or all of them.
 * @stability unstable
 * @since 0.0.1
 */
import { appName } from "@envoyos/react-host/AppLabel"
import { Button } from "@envoyos/ui/button"
import { PauseIcon, PlayIcon } from "@envoyos/ui/icons"
import { Exit } from "effect"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { pauseAgents } from "../atoms/agents.ts"

/**
 * Pauses or resumes the agents of `app`, or every agent when `app` is absent. Pausing every agent asks first, because
 * it stops work across the workspace.
 * @internal
 */
export function PauseAgents({ app, name, paused }: { app?: string; name?: string; paused: boolean }) {
  const { notify } = useScreen()
  const pause = useWrite(pauseAgents)
  const [confirming, setConfirming] = useState(false)

  const asks = !app && !paused
  const subject = app ? (name ?? appName(app)) + " agents" : "all agents"
  const submit = () =>
    pause.submit({ ...(app && { app }), paused: !paused }).then((exit) => {
      if (!Exit.isSuccess(exit)) return

      setConfirming(false)
      notify(subject.charAt(0).toUpperCase() + subject.slice(1) + (paused ? " resumed" : " paused"))
    })

  return (
    <div className="flex flex-wrap items-center gap-2">
      {pause.message() && !confirming && <span role="alert" className="text-xs text-danger-fg">{pause.message()}</span>}
      <Button
        size="sm"
        variant="secondary"
        loading={pause.pending && !confirming}
        disabled={pause.pending}
        onClick={() => {
          if (!asks) return void submit()

          pause.reset()
          setConfirming(true)
        }}
      >
        {paused ? <PlayIcon size={14} /> : <PauseIcon size={14} />}
        {(paused ? "Resume " : "Pause ") + subject}
      </Button>
      {confirming && (
        <Confirm
          title="Pause all agents?"
          action="Pause agents"
          danger
          pending={pause.pending}
          failure={pause.message()}
          onCancel={() => setConfirming(false)}
          onConfirm={() => void submit()}
        >
          <p>Agents stop starting new work. Running steps finish. You can resume at any time.</p>
        </Confirm>
      )}
    </div>
  )
}
