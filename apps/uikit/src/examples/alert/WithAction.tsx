/**
 * Alert example: alerts whose action changes their state.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { PauseIcon, PlayIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

/**
 * Alerts whose action changes their state.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function WithAction() {
  const [profileDone, setProfileDone] = useState(false)
  const [paused, setPaused] = useState(true)

  const finishProfile = () => {
    setProfileDone(true)
    toast.success("Profile complete", { description: "You can invite teammates now." })
  }

  const resume = () => {
    setPaused(false)
    toast.success("Deployments resumed", { description: "3 queued deploys are starting." })
  }

  const pause = () => {
    setPaused(true)
    toast("Deployments paused")
  }

  // A small button matches the alert's line height; a medium one would make a one-line alert taller.
  return (
    <div className="flex w-full max-w-[560px] flex-col gap-3">
      {profileDone ?
        (
          <Alert
            tone="success"
            title="Your profile is complete"
            action={
              <Button size="sm" variant="ghost" onClick={() => setProfileDone(false)}>
                Reset
              </Button>
            }
          />
        ) :
        (
          <Alert
            tone="warning"
            title="Finish your profile to invite teammates"
            action={
              <Button size="sm" variant="primary" onClick={finishProfile}>
                Finish setup
              </Button>
            }
          />
        )}
      {paused ?
        (
          <Alert
            title="Deployments are paused"
            action={
              <Button size="sm" variant="outline" onClick={resume}>
                <PlayIcon aria-hidden="true" />
                Resume
              </Button>
            }
          >
            3 deploys are waiting.
          </Alert>
        ) :
        (
          <Alert
            tone="success"
            title="Deployments are running"
            action={
              <Button size="sm" variant="outline" onClick={pause}>
                <PauseIcon aria-hidden="true" />
                Pause
              </Button>
            }
          />
        )}
    </div>
  )
}
