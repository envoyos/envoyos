/**
 * Alert example: one dismissible alert in each tone.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Alert, type AlertProps } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { RotateCcwIcon, XIcon } from "@envoyos/ui/icons"

interface Notice {
  readonly id: string
  readonly tone: NonNullable<AlertProps["tone"]>
  readonly title: string
  readonly body?: string
}

const NOTICES: ReadonlyArray<Notice> = [
  {
    id: "summaries",
    tone: "info",
    title: "Weekly summaries are off",
    body: "Mentions still arrive. You won't get a Monday email."
  },
  { id: "published", tone: "success", title: "Project published to the website" },
  { id: "trial", tone: "warning", title: "Your trial ends in 2 days" },
  {
    id: "payment",
    tone: "danger",
    title: "Payment failed",
    body: "Your card was declined. Update your payment method and try again."
  },
  { id: "roles", tone: "neutral", title: "Role changes apply the next time a member signs in" }
]

/**
 * One dismissible alert in each tone.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Tones() {
  const [shown, setShown] = useState(NOTICES)

  const dismiss = (id: string) => setShown((list) => list.filter((notice) => notice.id !== id))

  return (
    <div className="flex w-full max-w-[520px] flex-col gap-3">
      {shown.map((notice) => (
        <Alert
          key={notice.id}
          tone={notice.tone}
          title={notice.title}
          action={
            <Button variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={() => dismiss(notice.id)}>
              <XIcon aria-hidden="true" />
            </Button>
          }
        >
          {notice.body}
        </Alert>
      ))}
      {shown.length < NOTICES.length ?
        (
          <Button variant="ghost" className="self-center" onClick={() => setShown(NOTICES)}>
            <RotateCcwIcon aria-hidden="true" />
            Show all again
          </Button>
        ) :
        null}
    </div>
  )
}
