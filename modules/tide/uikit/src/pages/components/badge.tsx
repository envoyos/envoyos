import { useCallback, useState } from "react"

import { Badge, BadgeCount } from "@envoyos/tide-ui/badge"
import { Button } from "@envoyos/tide-ui/button"
import { toast } from "@envoyos/tide-ui/toast"
import { AtSignIcon, CheckCheckIcon, CheckIcon, InboxIcon, MailPlusIcon, SparklesIcon } from "lucide-react"

import { Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Badge",
  group: "Feedback",
  order: 3,
  lead: "Short status pills."
}

const TONES = [
  { tone: "live", label: "Published", dot: "pulse" },
  { tone: "paused", label: "Expiring", dot: true },
  { tone: "accent", label: "New", dot: false },
  { tone: "danger", label: "Failed", dot: false },
  { tone: "info", label: "Syncing", dot: true },
  { tone: "neutral", label: "Archived", dot: false },
  { tone: "solid", label: "Pro", dot: false },
  { tone: "outline", label: "Beta", dot: false }
] as const

const SIZES = ["sm", "md", "lg"] as const

function Counts() {
  const [inbox, setInbox] = useState(24)
  const [mentions, setMentions] = useState(3)
  const receive = useCallback(() => {
    setInbox((value) => value + 1)
    toast("New message from Lee Robinson", { description: "Re: Website launch checklist" })
  }, [])
  const readAll = useCallback(() => {
    setInbox(0)
    setMentions(0)
    toast.success("Marked everything as read")
  }, [])
  return (
    <div className="flex w-full max-w-[320px] flex-col gap-4">
      <ul className="flex flex-col rounded-xl bg-bg p-1.5 shadow-card dark:bg-bg-2">
        <li className="flex h-10 items-center gap-3 px-2.5 font-medium">
          <InboxIcon aria-hidden="true" className="size-4 text-icon" />
          Inbox
          {inbox > 0 ? <BadgeCount count={inbox} className="ml-auto" /> : null}
        </li>
        <li className="flex h-10 items-center gap-3 px-2.5 font-medium">
          <AtSignIcon aria-hidden="true" className="size-4 text-icon" />
          Mentions
          {mentions > 0 ? <BadgeCount count={mentions} className="ml-auto bg-accent-solid text-white" /> : null}
        </li>
      </ul>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={receive}>
          <MailPlusIcon aria-hidden="true" />
          Receive
        </Button>
        <Button variant="ghost" onClick={readAll} disabled={inbox === 0 && mentions === 0}>
          <CheckCheckIcon aria-hidden="true" />
          Mark all read
        </Button>
      </div>
    </div>
  )
}

const PROPS = [
  {
    name: "tone",
    type:
      "\"neutral\" | \"live\" | \"paused\" | \"accent\" | \"danger\" | \"info\" | \"solid\" | \"outline\" | \"glass\"",
    default: "\"neutral\"",
    description: "Meaning, carried by tint."
  },
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "22, 26 or 32px tall."
  },
  {
    name: "dot",
    type: "boolean | \"pulse\"",
    default: "false",
    description: "Leading status dot; pulse adds a slow ring."
  },
  { name: "count", type: "number", description: "BadgeCount: the number shown." },
  { name: "max", type: "number", default: "99", description: "BadgeCount: above this shows max+." }
] as const

export default function BadgePage() {
  return (
    <>
      <Section title="Tones">
        <Preview
          code={`<Badge tone="live" dot="pulse">Published</Badge>\n<Badge tone="accent">New</Badge>`}
        >
          {TONES.map((item) => (
            <Specimen key={item.tone} label={item.tone}>
              <Badge tone={item.tone} dot={item.dot}>
                {item.label}
              </Badge>
            </Specimen>
          ))}
        </Preview>
      </Section>

      <Section title="Sizes and icons">
        <Preview
          code={`<Badge size="lg" tone="accent"><SparklesIcon /> New</Badge>\n<Badge size="lg" tone="live"><CheckIcon /> Verified</Badge>`}
        >
          <Badge size="sm" tone="live" dot>
            Live
          </Badge>
          <Badge size="md" tone="live" dot>
            Live
          </Badge>
          <Badge size="lg" tone="live" dot="pulse">
            Live
          </Badge>
          <Badge size="lg" tone="accent">
            <SparklesIcon aria-hidden="true" />
            New
          </Badge>
          <Badge size="lg" tone="live">
            <CheckIcon aria-hidden="true" />
            Verified
          </Badge>
        </Preview>
      </Section>

      <Section title="Every tone at every size">
        <Preview code={`<Badge size="sm" tone="danger">Failed</Badge>`}>
          <div className="flex flex-col items-center gap-3">
            {SIZES.map((size) => (
              <div key={size} className="flex flex-wrap items-center justify-center gap-2">
                {TONES.map((item) => (
                  <Badge key={item.tone} tone={item.tone} size={size} dot={item.dot}>
                    {item.label}
                  </Badge>
                ))}
              </div>
            ))}
          </div>
        </Preview>
      </Section>

      <Section title="On colour">
        <Preview stage="white" code={`<Badge tone="glass" dot="pulse">Live</Badge>`}>
          <div className="flex h-24 w-64 items-start justify-end rounded-2xl bg-[linear-gradient(135deg,#2e2d7a,#0b5db3)] p-4">
            <Badge tone="glass" dot="pulse">
              Live
            </Badge>
          </div>
        </Preview>
      </Section>

      <Section title="Counts">
        <Preview height="lg" code={`<BadgeCount count={inbox} />`}>
          <Counts />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
