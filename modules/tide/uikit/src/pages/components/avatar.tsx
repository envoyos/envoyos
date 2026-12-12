import { useCallback, useMemo, useState } from "react"

import { Avatar, AvatarGroup } from "@envoyos/tide-ui/avatar"
import { Badge } from "@envoyos/tide-ui/badge"
import { Button } from "@envoyos/tide-ui/button"
import { Card } from "@envoyos/tide-ui/card"
import { toast } from "@envoyos/tide-ui/toast"
import { CalendarIcon, CheckIcon, PlusIcon } from "lucide-react"

import { Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import { avatar, type Member, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Avatar",
  group: "Display",
  order: 2,
  lead: "A person's image, with an initial as fallback.",
  uses: ["@ui-sdk/react/avatar"]
}

const FALLBACK_NAMES = ["Priya Raman", "Tomas Ek", "Ada Lovelace", "Noor Haddad", "Jun Park", "Sofia Rossi", "Leo Berg"]

const SIZES = ["xs", "sm", "md", "lg", "xl"] as const

const GROUP = TEAM.slice(0, 7)
const SHADCN = TEAM[0] as Member
const GUILLERMO = TEAM[1] as Member
const DAN = TEAM[4] as Member
const REVIEWERS = TEAM.slice(2, 7)

function DesignReview() {
  const [joined, setJoined] = useState(false)
  const people = useMemo(() => (joined ? [GUILLERMO, ...REVIEWERS] : REVIEWERS), [joined])
  const toggle = useCallback(() => {
    if (joined) {
      toast("You left the design review")
    } else {
      toast.success("You joined the design review", { description: "Thursday at 14:00, added to your calendar" })
    }
    setJoined(!joined)
  }, [joined])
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
        <Badge tone="accent">
          Weekly
        </Badge>
      </div>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <AvatarGroup max={4}>
            {people.map((member) => <Avatar key={member.username} name={member.name} src={avatar(member.username)} />)}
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

const PROPS = [
  {
    name: "name",
    type: "string",
    description: "Seeds the fallback; also the accessible name."
  },
  { name: "src", type: "string", description: "Image URL. Fades in when loaded." },
  { name: "color", type: "string", description: "Overrides the derived colour." },
  {
    name: "size",
    type: "\"xs\" | \"sm\" | \"md\" | \"lg\" | \"xl\"",
    default: "\"md\"",
    description: "20, 28, 36, 48 or 64px."
  },
  {
    name: "shape",
    type: "\"circle\" | \"square\"",
    default: "\"circle\"",
    description: "Square uses a 30% radius, for collections."
  },
  {
    name: "max",
    type: "number",
    default: "4",
    description: "AvatarGroup: how many before a +N chip."
  }
] as const

export default function AvatarPage() {
  return (
    <>
      <Section title="Sizes">
        <Preview code={`<Avatar name="shadcn" src={url} size="lg" />`}>
          {SIZES.map((size) => (
            <Specimen key={size} label={size}>
              <Avatar name={SHADCN.name} src={avatar(SHADCN.username)} size={size} />
            </Specimen>
          ))}
        </Preview>
      </Section>

      <Section title="Fallback colours">
        <Preview code={`<Avatar name="Priya Raman" />`}>
          {FALLBACK_NAMES.map((name) => (
            <Specimen key={name} label={name.split(" ")[0] ?? name}>
              <Avatar name={name} />
            </Specimen>
          ))}
        </Preview>
      </Section>

      <Section title="Colour and shape">
        <Preview
          code={`<Avatar name="Acme" color="#7c3aed" />\n<Avatar name="Theo Park" />\n<Avatar name="Northwind" shape="square" color="#0b7a52" />`}
        >
          <Specimen label="Acme, custom colour">
            <Avatar name="Acme" color="#7c3aed" />
          </Specimen>
          <Specimen label="Theo Park, derived colour">
            <Avatar name="Theo Park" />
          </Specimen>
          <Specimen label="square, for products">
            <Avatar name="Northwind" shape="square" color="#0b7a52" />
          </Specimen>
        </Preview>
      </Section>

      <Section title="Image">
        <Preview code={`<Avatar name="Guillermo Rauch" src={url} />`}>
          <Specimen label="loaded">
            <Avatar name={GUILLERMO.name} src={avatar(GUILLERMO.username)} />
          </Specimen>
          <Specimen label="failed">
            <Avatar name={GUILLERMO.name} src="/missing-portrait.png" />
          </Specimen>
          <Specimen label="square">
            <Avatar name={GUILLERMO.name} src={avatar(GUILLERMO.username)} shape="square" />
          </Specimen>
        </Preview>
      </Section>

      <Section title="Group">
        <Preview
          code={`<AvatarGroup max={4}>\n  {team.map((member) => <Avatar key={member.username} name={member.name} src={avatar(member.username)} />)}\n</AvatarGroup>`}
        >
          <div className="flex flex-col items-center gap-6">
            <div className="flex flex-col items-center gap-3">
              <AvatarGroup max={4}>
                {GROUP.map((member) => (
                  <Avatar
                    key={member.username}
                    name={member.name}
                    src={avatar(member.username)}
                  />
                ))}
              </AvatarGroup>
              <span className="text-sm text-fg-muted">{GROUP.length} people are editing this week</span>
            </div>
            <AvatarGroup max={4}>
              <Avatar name={DAN.name} src={avatar(DAN.username)} />
            </AvatarGroup>
          </div>
        </Preview>
      </Section>

      <Section title="On a card" lead="Join to see yourself added to the group.">
        <Preview
          code={`<AvatarGroup max={4}>\n  {going.map((member) => <Avatar key={member.username} name={member.name} src={avatar(member.username)} />)}\n</AvatarGroup>\n<Button onClick={join}><PlusIcon /> Join</Button>`}
        >
          <DesignReview />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
