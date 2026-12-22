/**
 * Timeline example: setup steps marked complete, current or upcoming.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { CheckIcon, RotateCcwIcon } from "@envoyos/ui/icons"
import { Timeline, TimelineConnector, TimelineItem, TimelineMarker, TimelineTitle } from "@envoyos/ui/timeline"
import { toast } from "@envoyos/ui/toast"

const STEPS = ["Create your workspace", "Invite your team", "Connect a payment method"] as const

/**
 * Setup steps marked complete, current or upcoming.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Setup() {
  const [current, setCurrent] = useState(1)

  const finished = current === STEPS.length

  const complete = () => {
    setCurrent(current + 1)
    if (current === STEPS.length - 1) {
      toast.success("Setup complete", { description: "Your workspace is ready" })
    }
  }

  return (
    <div className="flex w-full max-w-[360px] flex-col gap-5">
      <Timeline aria-label="Setup">
        {STEPS.map((title, index) => {
          const status = index < current ? "complete" : index === current ? "current" : "upcoming"

          return (
            <TimelineItem key={title} status={status}>
              <TimelineMarker tone={status === "complete" ? "valid" : "dot"}>
                {status === "complete" ? <CheckIcon aria-hidden="true" strokeWidth={3} /> : null}
              </TimelineMarker>
              <TimelineConnector />
              <TimelineTitle className={status === "upcoming" ? "text-fg-subtle" : ""}>{title}</TimelineTitle>
            </TimelineItem>
          )
        })}
      </Timeline>
      {finished ?
        (
          <Button variant="secondary" onClick={() => setCurrent(0)} className="self-start">
            <RotateCcwIcon aria-hidden="true" />
            Start over
          </Button>
        ) :
        (
          <Button onClick={complete} className="self-start">
            <CheckIcon aria-hidden="true" />
            Complete this step
          </Button>
        )}
    </div>
  )
}
