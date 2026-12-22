/**
 * Card example: a plan card that upgrades with a pending button and asks before it cancels.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@envoyos/ui/alert-dialog"
import { Badge } from "@envoyos/ui/badge"
import { Button } from "@envoyos/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@envoyos/ui/card"
import { CreditCardIcon, SparklesIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

/**
 * A plan card that upgrades with a pending button and asks before it cancels.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function WithActions() {
  const [pro, setPro] = useState(false)

  // The returned Promise keeps the button pending until the payment settles.
  const upgrade = () =>
    new Promise((resolve) => setTimeout(resolve, 1200)).then(() => {
      setPro(true)
      toast.success("Welcome to Pro", { description: "Your card ending 4242 was charged $12" })
    })

  const cancel = () => {
    setPro(false)
    toast("Back on the Free plan")
  }

  return (
    <Card className="w-full max-w-[360px]">
      <CardHeader>
        <span className="flex items-center justify-between gap-3">
          <CardTitle>{pro ? "You're on Pro" : "Upgrade to Pro"}</CardTitle>
          {pro ?
            (
              <Badge tone="live" dot>
                Active
              </Badge>
            ) :
            (
              <Badge tone="accent">
                <SparklesIcon aria-hidden="true" />
                Popular
              </Badge>
            )}
        </span>
        <CardDescription>Unlimited projects and priority support</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex h-12 items-center justify-between rounded-md bg-field px-4 text-[15px]">
          <span className="flex items-center gap-2 font-medium">
            <CreditCardIcon aria-hidden="true" className="size-4 text-icon" />
            Billing
          </span>
          <span className="text-fg-muted">{pro ? "Renews Jan 11" : "$12 per month"}</span>
        </div>
      </CardContent>
      <CardFooter>
        {pro ?
          (
            <AlertDialog>
              <AlertDialogTrigger variant="secondary" block>
                Cancel plan
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader icon={<CreditCardIcon aria-hidden="true" />}>
                  <AlertDialogTitle>Cancel your Pro plan?</AlertDialogTitle>
                  <AlertDialogDescription>
                    You move to the Free plan now and lose unlimited projects and priority support.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep Pro</AlertDialogCancel>
                  <AlertDialogAction action={cancel}>Cancel plan</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) :
          (
            <Button block onClick={upgrade}>
              Upgrade now
            </Button>
          )}
      </CardFooter>
    </Card>
  )
}
