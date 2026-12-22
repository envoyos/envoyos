/**
 * Dialog example: switching plans keeps the dialog open until the change goes through.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@envoyos/ui/dialog"
import { CreditCardIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

const PRICES = { Pro: "$20", Team: "$40" } as const

/**
 * Switching plans keeps the dialog open until the change goes through.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function AsyncClose() {
  const [plan, setPlan] = useState<keyof typeof PRICES>("Pro")

  const next = plan === "Pro" ? "Team" : "Pro"

  // The returned Promise keeps the dialog open, with the button pending, until it settles.
  const change = () =>
    new Promise((resolve) => setTimeout(resolve, 1500)).then(() => {
      setPlan(next)
      toast.success(`You're on ${next}`, { description: "The new price shows on your next invoice." })
    })

  return (
    <div className="flex w-full max-w-[400px] items-center gap-3 rounded-xl bg-bg p-4 shadow-hairline">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-field text-icon-strong">
        <CreditCardIcon aria-hidden="true" className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">{plan} plan</span>
        <span className="text-sm text-fg-muted">{PRICES[plan]} per seat each month</span>
      </div>
      <Dialog>
        <DialogTrigger variant="outline">Switch to {next}</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Switch to {next}?</DialogTitle>
            <DialogDescription>
              The new plan starts today. You will be billed the difference.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose>Cancel</DialogClose>
            <DialogClose variant="primary" action={change}>
              Switch plan
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
