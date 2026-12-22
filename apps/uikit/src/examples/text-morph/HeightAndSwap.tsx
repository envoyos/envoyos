/**
 * Text morph example: a step tray that animates its height and slides its content in the direction of travel.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { MorphHeight, MorphSwap } from "@envoyos/ui/morph"

const STEPS = [
  { title: "Pick a workspace", body: "Which workspace should this project live in?" },
  { title: "Choose a plan", body: "Free, Team or Enterprise. You can change it later from the workspace settings." },
  { title: "Done", body: "Your project is ready. Invite your team to get started." }
] as const

/**
 * A step tray that animates its height and slides its content in the direction of travel.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function HeightAndSwap() {
  const [step, setStep] = useState(0)
  const [direction, setDirection] = useState(1)

  const current = STEPS[step] ?? STEPS[0]

  const back = () => {
    setDirection(-1)
    setStep(Math.max(0, step - 1))
  }

  const next = () => {
    setDirection(1)
    setStep((step + 1) % STEPS.length)
  }

  return (
    <div className="flex w-full max-w-[340px] flex-col gap-4">
      <div className="rounded-lg bg-bg shadow-card dark:bg-bg-2">
        <MorphHeight>
          <MorphSwap id={step} direction={direction} className="flex flex-col gap-1.5 p-5">
            <span className="text-[17px] leading-6 font-semibold">{current.title}</span>
            <p className="m-0 text-[15px] leading-[22px] text-fg-muted">{current.body}</p>
          </MorphSwap>
        </MorphHeight>
      </div>
      <div className="flex justify-between gap-2">
        <Button variant="secondary" onClick={back} disabled={step === 0}>
          Back
        </Button>
        <Button onClick={next}>{step === STEPS.length - 1 ? "Start over" : "Next"}</Button>
      </div>
    </div>
  )
}
