import { useCallback, useState } from "react"

import { Accordion, AccordionItem, AccordionPanel, AccordionTrigger } from "@envoyos/tide-ui/accordion"
import { Avatar } from "@envoyos/tide-ui/avatar"
import { Badge } from "@envoyos/tide-ui/badge"
import { Button } from "@envoyos/tide-ui/button"
import { Label } from "@envoyos/tide-ui/label"
import { Switch } from "@envoyos/tide-ui/switch"
import { toast } from "@envoyos/tide-ui/toast"
import { BellIcon, CreditCardIcon, LaptopIcon, ShieldCheckIcon, SmartphoneIcon, UserIcon } from "lucide-react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar, type Member, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Accordion",
  group: "Display",
  order: 6,
  lead: "Stacked panels that open one at a time or together.",
  uses: ["@ui-sdk/react/accordion"]
}

const FAQ = [
  {
    value: "what",
    q: "Is it accessible?",
    a: "Yes. It follows the WAI-ARIA accordion pattern, with full keyboard support and the right roles on every part."
  },
  {
    value: "cost",
    q: "Is it styled?",
    a: "It comes with calm defaults that follow your theme tokens. Pass a className to change anything."
  },
  {
    value: "accounts",
    q: "Can several items be open?",
    a: "Yes. Set multiple and each item opens and closes on its own."
  },
  {
    value: "rules",
    q: "Is it animated?",
    a: "Panels animate their measured height, and the icon turns with a small spring. Reduced motion skips both."
  }
] as const

const FIRST_OPEN = ["what"]

const GUILLERMO = TEAM[1] as Member

const SESSIONS = [
  { id: "mac", device: "MacBook Pro", where: "Berlin, this device", Icon: LaptopIcon, current: true },
  { id: "phone", device: "iPhone 16", where: "Berlin, 2 hours ago", Icon: SmartphoneIcon, current: false },
  { id: "pc", device: "Windows PC", where: "Lisbon, 3 days ago", Icon: LaptopIcon, current: false }
] as const

const editProfile = () => toast("Profile editor opened")

function SettingRow({
  id,
  title,
  detail,
  defaultChecked
}: {
  readonly id: string
  readonly title: string
  readonly detail: string
  readonly defaultChecked: boolean
}) {
  const [checked, setChecked] = useState(defaultChecked)
  const change = useCallback(
    (next: boolean) => {
      setChecked(next)
      toast(next ? `${title} on` : `${title} off`)
    },
    [title]
  )
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <Label htmlFor={id} className="flex flex-col items-start gap-0.5">
        <span className="font-medium text-fg">{title}</span>
        <span className="text-sm font-normal text-fg-muted">{detail}</span>
      </Label>
      <Switch id={id} checked={checked} onCheckedChange={change} />
    </div>
  )
}

function Sessions() {
  const [sessions, setSessions] = useState<ReadonlyArray<(typeof SESSIONS)[number]>>(SESSIONS)
  const signOutOthers = useCallback(() => {
    setSessions((current) => current.filter((session) => session.current))
    toast.success("Signed out of other devices")
  }, [])
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {sessions.map((session) => (
          <li key={session.id} className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-md bg-field text-icon-strong">
              <session.Icon aria-hidden="true" className="size-4" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-medium text-fg">{session.device}</span>
              <span className="text-sm">{session.where}</span>
            </span>
            {session.current ? <Badge tone="live">This device</Badge> : null}
          </li>
        ))}
      </ul>
      <Button variant="secondary" onClick={signOutOthers} disabled={sessions.length === 1} className="self-start">
        Sign out other devices
      </Button>
    </div>
  )
}

const PROFILE_ICON = <UserIcon aria-hidden="true" className="size-4 text-icon" />
const BELL_ICON = <BellIcon aria-hidden="true" className="size-4 text-icon" />
const SHIELD_ICON = <ShieldCheckIcon aria-hidden="true" className="size-4 text-icon" />
const CARD_ICON = <CreditCardIcon aria-hidden="true" className="size-4 text-icon" />

const PROPS = [
  {
    name: "variant",
    type: "\"cards\" | \"grouped\" | \"plain\"",
    default: "\"cards\"",
    description: "FAQ pills, a settings card, or bare rows."
  },
  {
    name: "multiple",
    type: "boolean",
    default: "false",
    description: "Allow several items open at once."
  },
  {
    name: "collapsible",
    type: "boolean",
    default: "true",
    description: "Let the only open item close."
  },
  { name: "defaultValue", type: "string[]", description: "Items open at first." },
  { name: "value / onValueChange", type: "string[]", description: "Control which items are open." },
  { name: "icon", type: "ReactNode", description: "AccordionTrigger: replaces the plus." }
] as const

export default function AccordionPage() {
  return (
    <>
      <Section title="Cards">
        <Preview
          height="xl"
          code={`<Accordion defaultValue={["what"]}>\n  <AccordionItem value="what">\n    <AccordionTrigger>Is it accessible?</AccordionTrigger>\n    <AccordionPanel>Yes. It follows the WAI-ARIA pattern.</AccordionPanel>\n  </AccordionItem>\n</Accordion>`}
        >
          <Accordion defaultValue={FIRST_OPEN} className="max-w-[560px]">
            {FAQ.map((item) => (
              <AccordionItem key={item.value} value={item.value}>
                <AccordionTrigger>{item.q}</AccordionTrigger>
                <AccordionPanel>{item.a}</AccordionPanel>
              </AccordionItem>
            ))}
          </Accordion>
        </Preview>
      </Section>

      <Section title="Grouped">
        <Preview
          stage="white"
          height="xl"
          code={`<Accordion variant="grouped" multiple>\n  <AccordionItem value="notifications">\n    <AccordionTrigger>Notifications</AccordionTrigger>\n    <AccordionPanel><Switch checked={mentions} onCheckedChange={setMentions} /></AccordionPanel>\n  </AccordionItem>\n</Accordion>`}
        >
          <Accordion variant="grouped" multiple className="max-w-[440px]">
            <AccordionItem value="profile">
              <AccordionTrigger>
                <span className="flex items-center gap-3">
                  {PROFILE_ICON}
                  Profile
                </span>
              </AccordionTrigger>
              <AccordionPanel>
                <div className="flex items-center gap-3">
                  <Avatar name={GUILLERMO.name} src={avatar(GUILLERMO.username)} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-medium text-fg">{GUILLERMO.name}</span>
                    <span className="truncate text-sm">{GUILLERMO.email}</span>
                  </span>
                  <Button variant="secondary" onClick={editProfile}>
                    Edit
                  </Button>
                </div>
              </AccordionPanel>
            </AccordionItem>
            <AccordionItem value="notifications">
              <AccordionTrigger>
                <span className="flex items-center gap-3">
                  {BELL_ICON}
                  Notifications
                </span>
              </AccordionTrigger>
              <AccordionPanel>
                <SettingRow id="mentions" title="Mentions" detail="Email me when someone mentions me" defaultChecked />
                <SettingRow
                  id="summary"
                  title="Weekly summary"
                  detail="Every Monday at 9:00"
                  defaultChecked={false}
                />
              </AccordionPanel>
            </AccordionItem>
            <AccordionItem value="security">
              <AccordionTrigger>
                <span className="flex items-center gap-3">
                  {SHIELD_ICON}
                  Security
                </span>
              </AccordionTrigger>
              <AccordionPanel>
                <Sessions />
              </AccordionPanel>
            </AccordionItem>
            <AccordionItem value="billing" disabled>
              <AccordionTrigger>
                <span className="flex items-center gap-3">
                  {CARD_ICON}
                  Billing, available on the Team plan
                </span>
              </AccordionTrigger>
              <AccordionPanel>Invoices, payment methods and usage.</AccordionPanel>
            </AccordionItem>
          </Accordion>
        </Preview>
      </Section>

      <Section title="Plain">
        <Preview height="lg" code={`<Accordion variant="plain">…</Accordion>`}>
          <Accordion variant="plain" className="max-w-[440px]">
            <AccordionItem value="why">
              <AccordionTrigger>
                Why can I only see projects I belong to, and how do I get access to the others?
              </AccordionTrigger>
              <AccordionPanel>
                Projects are private to their members. Ask an owner to invite you from the project's member settings.
              </AccordionPanel>
            </AccordionItem>
            <AccordionItem value="data">
              <AccordionTrigger>Where are my files stored?</AccordionTrigger>
              <AccordionPanel>In your workspace storage, encrypted at rest.</AccordionPanel>
            </AccordionItem>
          </Accordion>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
