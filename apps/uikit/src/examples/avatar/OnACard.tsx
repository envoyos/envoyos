/**
 * Avatar example: an event card whose group grows when you join.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Avatar, AvatarGroup } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import { Button } from "@envoyos/ui/button"
import { Card } from "@envoyos/ui/card"
import { CalendarIcon, CheckIcon, PlusIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

const YOU = "Ana Silva"

const REVIEWERS = ["Mira Okafor", "Jonah Pierce", "Leila Haddad", "Kenji Watanabe", "Priya Nair"] as const

/**
 * An event card whose group grows when you join.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function OnACard() {
  const [joined, setJoined] = useState(false)

  const people = joined ? [YOU, ...REVIEWERS] : REVIEWERS

  const toggle = () => {
    if (joined) {
      toast("You left the design review")
    } else {
      toast.success("You joined the design review", { description: "Thursday at 14:00, added to your calendar" })
    }

    setJoined(!joined)
  }

  return (
    <Card className="w-full max-w-[400px] gap-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="font-semibold">Design review</span>
          <span className="flex items-center gap-1.5 text-sm text-fg-muted">
            <CalendarIcon aria-hidden="true" className="size-4 text-icon" />
            Thursday, 14:00 to 15:00
          </span>
        </div>
        <Badge tone="accent">Weekly</Badge>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <AvatarGroup max={4}>
            {people.map((name) => <Avatar key={name} name={name} />)}
          </AvatarGroup>
          <span className="text-sm text-fg-muted tabular">{people.length} going</span>
        </div>
        <Button variant={joined ? "secondary" : "primary"} onClick={toggle}>
          {joined ? <CheckIcon aria-hidden="true" /> : <PlusIcon aria-hidden="true" />}
          {joined ? "Going" : "Join"}
        </Button>
      </div>
    </Card>
  )
}
