/**
 * Which install plan the screen shows, and which one waits.
 * @stability unstable
 * @since 0.0.1
 */
import type { Request, Review } from "@envoyos/protocol/Agent"
import { useState } from "react"

import type { HostRequests } from "./useHostRequests.ts"

type Plan = typeof Review.Type

/**
 * A review this screen asked for opens at once. One from before only waits, because a dialog nobody asked for is in
 * the way. `shown` outlives its plan, which the host clears once the app is installed.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useInstallReview({ host, last }: HostRequests) {
  const plan = host?.review && host.review.expires > Date.now() ? host.review : undefined
  const [open, setOpen] = useState<Plan>()
  const [answered, setAnswered] = useState<typeof Request.Type>()

  const latest = host?.history[0]
  // The host keeps the plan of a one-step install so it can resume. It waits for no answer.
  const resuming = latest?.phase === "running" && latest.action.startsWith("install ")
  const asked = last?.phase === "complete" && last.request !== answered &&
    (last.request.action === "review" || last.request.action === "install")
  const shown = open ?? (plan && asked && !resuming ? plan : undefined)
  if (shown && !open) setOpen(shown)

  return {
    shown,
    waiting: shown || resuming || last?.phase === "running" ? undefined : plan,
    open: () => setOpen(plan),
    close: () => {
      setAnswered(last?.request)
      setOpen(undefined)
    }
  }
}
