import { useCallback, useState } from "react"

import { Button } from "@envoyos/tide-ui/button"
import type { ScheduleDialogProps, ScheduleSlot } from "@envoyos/tide-ui/tide/suggestions/schedule-dialog"
import { ScheduleDialog } from "@envoyos/tide-ui/tide/suggestions/schedule-dialog"
import { toast } from "@envoyos/tide-ui/toast"

import { ChoiceBar } from "../../docs/choice-bar.tsx"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Schedule dialog",
  group: "Suggestions",
  order: 4,
  lead:
    "When to be reminded to post, or to write a reply: the best times, or any day and quarter hour, on the user's clock.",
  uses: ["@ui-sdk/react/dialog", "@ui-sdk/react/calendar", "@ui-sdk/react/select"]
}

const ZONE = "Asia/Kolkata"

/** Example best times: hours from now with made-up activity. */
const hoursFromNow = (hours: number) => new Date(Math.ceil(Date.now() / 3_600_000 + hours) * 3_600_000)
const SLOTS: ReadonlyArray<ScheduleSlot> = [
  { at: hoursFromNow(2), activity: 31 },
  { at: hoursFromNow(5), activity: 64 },
  { at: hoursFromNow(20), activity: 88 },
  { at: hoursFromNow(28), activity: 52 },
  { at: hoursFromNow(44), activity: 70 }
]
const NO_SLOTS: ReadonlyArray<ScheduleSlot> = []
const EXPIRES = hoursFromNow(6)
const SCHEDULED = hoursFromNow(20)

const SAID = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, dateStyle: "medium", timeStyle: "short" })
const said = (at: Date) => toast.success({ title: `Scheduled for ${SAID.format(at)}` })
const unscheduled = () => toast.success({ title: "Back in the tray" })

type Demo = "post" | "shaded" | "reply" | "loading" | "none" | "scheduled"

/** Example shading: mornings, lunch and evenings good, nights not, on the dialog's clock. */
const HOUR_OF = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "numeric", hourCycle: "h23" })
const shading = (at: Date) => {
  const hour = Number(HOUR_OF.format(at))
  const peak = (centre: number, width: number) => Math.exp(-((hour - centre) ** 2) / (2 * width ** 2))
  return Math.min(1, peak(9, 1.5) * 0.8 + peak(13, 1.2) * 0.6 + peak(20, 1.8))
}

const DEMOS: Readonly<Record<Demo, Omit<ScheduleDialogProps, "open" | "onOpenChange" | "onSchedule">>> = {
  post: {
    slots: SLOTS,
    timeZone: ZONE,
    title: "Schedule post"
  },
  shaded: {
    slots: SLOTS,
    timeZone: ZONE,
    shading,
    title: "Schedule post"
  },
  reply: {
    slots: SLOTS,
    timeZone: ZONE,
    until: EXPIRES,
    title: "Schedule reply"
  },
  loading: { slots: undefined, timeZone: ZONE, title: "Schedule post" },
  none: { slots: NO_SLOTS, timeZone: ZONE, title: "Schedule post" },
  scheduled: {
    slots: SLOTS,
    timeZone: ZONE,
    scheduledAt: SCHEDULED,
    onUnschedule: unscheduled,
    title: "Schedule post"
  }
}

const OPTIONS = [
  ["post", "A post"],
  ["shaded", "With shading"],
  ["reply", "A reply that expires"],
  ["loading", "Times loading"],
  ["none", "No best times"],
  ["scheduled", "Already scheduled"]
] as const

function Demos() {
  const [demo, setDemo] = useState<Demo>("post")
  const [open, setOpen] = useState(false)
  const show = useCallback(() => setOpen(true), [])
  return (
    <div className="flex w-full max-w-[600px] flex-col gap-4">
      <DemoBar>
        <ChoiceBar label="State" options={OPTIONS} value={demo} onChange={setDemo} />
      </DemoBar>
      <Button variant="secondary" onClick={show} className="self-center">Open the dialog</Button>
      <ScheduleDialog open={open} onOpenChange={setOpen} onSchedule={said} {...DEMOS[demo]} />
    </div>
  )
}

export default function ScheduleDialogPage() {
  return (
    <Section
      title="States"
      lead="A post, a post with each time shaded by how good it is (open the time list), a reply with its expiry, times loading, none to suggest, and one already scheduled (Move and Unschedule)."
    >
      <Preview height="md">
        <Demos />
      </Preview>
      <Note>
        With no best times the list says so and the calendar still works. The best time still open is chosen when it
        opens, so Schedule is one press away. Only future times are available. Choosing a time past expiry keeps the
        suggestion through the scheduled day. Open from a suggestion’s menu or press P in Suggestions. A sheet on
        phones.
      </Note>
    </Section>
  )
}
