/**
 * Progress example: deploy steps that advance one after another.
 * @stability unstable
 * @since 0.0.1
 */
import { useEffect, useRef, useState } from "react"

import { Button } from "@envoyos/ui/button"
import { RocketIcon } from "@envoyos/ui/icons"
import { ProgressSteps, type Step } from "@envoyos/ui/progress"
import { toast } from "@envoyos/ui/toast"

const STEPS = [
  { id: "install", label: "Install dependencies", meta: "318 packages" },
  { id: "build", label: "Build the app", meta: "Website" },
  { id: "deploy", label: "Deploy to production", meta: "3 regions" }
] as const

/**
 * Deploy steps that advance one after another.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Steps() {
  // How many steps are done; -1 before the first deploy.
  const [done, setDone] = useState(-1)
  const timers = useRef<Array<number>>([])

  const clearTimers = () => {
    for (const id of timers.current) window.clearTimeout(id)
  }

  useEffect(() => clearTimers, [])

  const deploy = () => {
    clearTimers()
    setDone(0)

    timers.current = [1400, 2800, 3800].map((at, index) => window.setTimeout(() => setDone(index + 1), at))
    timers.current.push(
      window.setTimeout(
        () => toast.success("Deployed to production", { description: "Website is live in 3 regions." }),
        3800
      )
    )
  }

  const steps: Array<Step> = STEPS.map((step, index) => ({
    ...step,
    status: index < done ? "done" : index === done ? "active" : "pending"
  }))

  const running = done >= 0 && done < STEPS.length

  return (
    <div className="flex w-full max-w-[400px] flex-col gap-4">
      <ProgressSteps steps={steps} />
      <Button block onClick={deploy} loading={running}>
        <RocketIcon aria-hidden="true" />
        {done >= STEPS.length ? "Deploy again" : "Deploy"}
      </Button>
    </div>
  )
}
