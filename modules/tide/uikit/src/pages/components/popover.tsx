import { type ChangeEvent, useCallback, useState } from "react"

import { Avatar } from "@envoyos/tide-ui/avatar"
import { Button } from "@envoyos/tide-ui/button"
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger
} from "@envoyos/tide-ui/popover"
import { toast } from "@envoyos/tide-ui/toast"
import { CheckIcon, CopyIcon, InfoIcon, MessageSquareIcon, Share2Icon, UsersIcon } from "lucide-react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Popover",
  group: "Overlays",
  order: 4,
  lead: "Content anchored to its trigger.",
  uses: ["@ui-sdk/react/popover"]
}

const OWNER = { name: "Guillermo Rauch", username: "rauchg", role: "Founder" } as const

const message = () => toast("Opened a message to Guillermo Rauch")

const PEOPLE = TEAM.slice(1, 4)
const ROLES = ["Owner", "Editor", "Viewer"] as const

function SharePopover() {
  const [copied, setCopied] = useState(false)
  const copy = useCallback(async () => {
    await navigator.clipboard.writeText("https://app.example.com/p/website")
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }, [])
  return (
    <Popover>
      <PopoverTrigger>
        <Share2Icon aria-hidden="true" />
        Share
      </PopoverTrigger>
      <PopoverContent showClose className="w-[320px]">
        <PopoverTitle>Invite link</PopoverTitle>
        <PopoverDescription>Anyone with it can view the Website project.</PopoverDescription>
        <div className="mt-3 flex h-11 items-center gap-2 rounded-md bg-field ps-3 pe-1.5 text-[15px] font-medium">
          <span className="min-w-0 flex-1 truncate">app.example.com/p/website</span>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={copied ? "Copied" : "Copy invite link"}
            onClick={copy}
          >
            {copied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
          </Button>
        </div>
        <p className="mt-4 mb-2 text-[12px] font-medium text-fg-subtle">People with access</p>
        <ul className="flex flex-col gap-2.5">
          {PEOPLE.map((person, index) => (
            <li key={person.username} className="flex items-center gap-3 text-sm">
              <Avatar size="sm" name={person.name} src={avatar(person.username)} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{person.name}</span>
                <span className="truncate text-[12px] text-fg-muted">{person.email}</span>
              </span>
              <span className="text-[13px] text-fg-muted">{ROLES[index]}</span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}

const MAX_SEATS = 500

function SeatsForm() {
  const [seats, setSeats] = useState(10)
  const [draft, setDraft] = useState("10")
  const count = Number(draft)
  const valid = Number.isInteger(count) && count >= 1 && count <= MAX_SEATS
  const change = useCallback((event: ChangeEvent<HTMLInputElement>) => setDraft(event.target.value), [])
  // Opening starts from the saved value, so a cancelled edit never leaks into the next one.
  const reset = useCallback((open: boolean) => {
    if (open) {
      setDraft(String(seats))
    }
  }, [seats])
  const save = useCallback(() => {
    setSeats(count)
    toast.success(`Plan updated to ${count} seats`, { description: `$${count * 12} a month` })
  }, [count])
  return (
    <Popover onOpenChange={reset}>
      <PopoverTrigger variant="outline">
        <UsersIcon aria-hidden="true" />
        Plan: {seats} seats
      </PopoverTrigger>
      <PopoverContent className="w-[280px]">
        <PopoverTitle>Seats</PopoverTitle>
        <PopoverDescription>$12 per seat each month.</PopoverDescription>
        <label className="mt-3 flex h-11 items-center gap-2 rounded-md bg-field px-3 transition-shadow focus-within:shadow-focus">
          <input
            value={draft}
            onChange={change}
            inputMode="numeric"
            aria-label="Seats"
            aria-invalid={!valid}
            className="min-w-0 flex-1 bg-transparent font-medium tabular outline-none"
          />
          <span className="text-fg-subtle">seats</span>
        </label>
        <p className="mt-1.5 text-[13px] text-fg-muted tabular" aria-live="polite">
          {valid ? `$${count * 12} a month` : `Enter 1 to ${MAX_SEATS} seats`}
        </p>
        <div className="mt-3 flex gap-2">
          <PopoverClose variant="ghost" className="min-w-0 flex-1">
            Cancel
          </PopoverClose>
          <PopoverClose variant="primary" className="min-w-0 flex-1" disabled={!valid} onClick={save}>
            Save
          </PopoverClose>
        </div>
      </PopoverContent>
    </Popover>
  )
}

const PROPS = [
  {
    name: "presentation",
    type: "\"popover\" | \"sheet\" | \"auto\"",
    default: "\"auto\"",
    description: "Sheet on small touch screens."
  },
  {
    name: "openOnHover",
    type: "boolean",
    default: "false",
    description: "Open when the pointer rests on the trigger."
  },
  {
    name: "modal",
    type: "boolean | \"trap-focus\"",
    default: "false",
    description: "Trap focus and make the page inert."
  },
  {
    name: "side / align",
    type: "Side / Align",
    default: "\"bottom\" / \"center\"",
    description: "On PopoverContent: where it opens."
  },
  {
    name: "sideOffset",
    type: "number",
    default: "8",
    description: "On PopoverContent: gap to the trigger."
  },
  {
    name: "arrow",
    type: "boolean",
    default: "false",
    description: "On PopoverContent: a pointer toward the trigger."
  },
  {
    name: "showClose",
    type: "boolean",
    default: "false",
    description: "On PopoverContent: a small corner close button."
  }
] as const

export default function PopoverPage() {
  return (
    <>
      <Section title="Basic">
        <Preview
          code={`<Popover>
  <PopoverTrigger><Share2Icon /> Share</PopoverTrigger>
  <PopoverContent>
    <PopoverTitle>Invite link</PopoverTitle>
    <PopoverDescription>Anyone with it can view the Website project.</PopoverDescription>
  </PopoverContent>
</Popover>`}
        >
          <SharePopover />
        </Preview>
      </Section>

      <Section title="With an arrow">
        <Preview code={`<PopoverContent arrow side="top">…</PopoverContent>`}>
          <Popover>
            <PopoverTrigger size="icon" variant="soft" aria-label="About roles">
              <InfoIcon aria-hidden="true" />
            </PopoverTrigger>
            <PopoverContent arrow side="top" className="w-[240px]">
              <PopoverTitle>Roles</PopoverTitle>
              <PopoverDescription>
                Admins manage billing and members. Editors change projects. Viewers can only read.
              </PopoverDescription>
            </PopoverContent>
          </Popover>
        </Preview>
      </Section>

      <Section title="Inline editing">
        <Preview
          code={`<Popover onOpenChange={reset}>\n  <PopoverContent>\n    <input value={draft} onChange={change} />\n    <PopoverClose variant="ghost">Cancel</PopoverClose>\n    <PopoverClose variant="primary" onClick={save}>Save</PopoverClose>\n  </PopoverContent>\n</Popover>`}
        >
          <SeatsForm />
        </Preview>
      </Section>

      <Section title="Open on hover">
        <Preview code={`<Popover openOnHover delay={300}>…</Popover>`}>
          <Popover openOnHover delay={300}>
            <PopoverTrigger variant="ghost">
              <Avatar size="xs" name={OWNER.name} src={avatar(OWNER.username)} />
              Hover for the owner
            </PopoverTrigger>
            <PopoverContent side="right" className="w-[260px]">
              <div className="flex items-center gap-3">
                <Avatar name={OWNER.name} src={avatar(OWNER.username)} />
                <div className="min-w-0">
                  <PopoverTitle>{OWNER.name}</PopoverTitle>
                  <PopoverDescription>{OWNER.role}, online now</PopoverDescription>
                </div>
              </div>
              <p className="mt-3 text-sm text-fg-muted">Owns Website and Mobile app. Usually replies within an hour.</p>
              <PopoverClose className="mt-3 w-full" onClick={message}>
                <MessageSquareIcon aria-hidden="true" />
                Send a message
              </PopoverClose>
            </PopoverContent>
          </Popover>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
