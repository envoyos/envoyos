import { Avatar } from "@envoyos/tide-ui/avatar"
import { Label } from "@envoyos/tide-ui/label"
import { Radio, RadioCard, RadioGroup } from "@envoyos/tide-ui/radio-group"

import { Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import { avatar, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Radio group",
  group: "Forms",
  order: 10,
  lead: "Pick one option from a list.",
  uses: ["@ui-sdk/react/radio", "web-haptics"]
}

const OWNER_CARDS = TEAM.slice(0, 4).map((member) => ({
  value: member.username,
  title: member.name,
  icon: (
    <span aria-hidden="true" className="inline-flex">
      <Avatar name={member.name} src={avatar(member.username)} size="sm" />
    </span>
  ),
  description: member.status === "offline" ? "Away until Monday" : member.role,
  disabled: member.status === "offline"
}))

const PROPS = [
  {
    name: "value / defaultValue",
    type: "string | null",
    description: "The checked radio's value."
  },
  {
    name: "onValueChange",
    type: "(value, details) => void",
    description: "Runs when selection changes."
  },
  { name: "loop", type: "boolean", default: "true", description: "Arrow keys wrap around." },
  { name: "Radio value", type: "string", description: "Required on each Radio and RadioCard." },
  {
    name: "RadioCard title / description / trailing / icon",
    type: "ReactNode",
    description: "The row's content."
  }
] as const

export default function RadioGroupPage() {
  return (
    <>
      <Section title="Default">
        <Preview
          code={`<RadioGroup defaultValue="comfortable">\n  <Label><Radio value="comfortable" />Comfortable</Label>\n  …\n</RadioGroup>`}
        >
          <RadioGroup defaultValue="comfortable" aria-label="Density">
            <Label>
              <Radio value="comfortable" />
              Comfortable
            </Label>
            <Label>
              <Radio value="compact" />
              Compact
            </Label>
            <Label>
              <Radio value="spacious" disabled />
              Spacious
            </Label>
          </RadioGroup>
        </Preview>
      </Section>

      <Section title="States">
        <Preview code={`<RadioGroup disabled defaultValue="on">…</RadioGroup>`}>
          <Specimen label="off">
            <RadioGroup aria-label="Off">
              <Radio value="on" aria-label="Off" />
            </RadioGroup>
          </Specimen>
          <Specimen label="on">
            <RadioGroup defaultValue="on" aria-label="On">
              <Radio value="on" aria-label="On" />
            </RadioGroup>
          </Specimen>
          <Specimen label="disabled">
            <RadioGroup disabled aria-label="Disabled">
              <Radio value="on" aria-label="Disabled" />
            </RadioGroup>
          </Specimen>
          <Specimen label="disabled on">
            <RadioGroup disabled defaultValue="on" aria-label="Disabled and on">
              <Radio value="on" aria-label="Disabled and on" />
            </RadioGroup>
          </Specimen>
        </Preview>
      </Section>

      <Section title="Cards">
        <Preview
          height="lg"
          code={`<RadioGroup defaultValue="shadcn">\n  <RadioCard value="shadcn" title="shadcn" icon={…} />\n</RadioGroup>`}
        >
          <RadioGroup defaultValue="shadcn" aria-label="Owner" className="w-full max-w-96 gap-2">
            {OWNER_CARDS.map((owner) => (
              <RadioCard
                key={owner.value}
                value={owner.value}
                title={owner.title}
                description={owner.description}
                icon={owner.icon}
                disabled={owner.disabled}
              />
            ))}
          </RadioGroup>
        </Preview>
      </Section>

      <Section title="With a trailing value">
        <Preview
          height="lg"
          code={`<RadioCard value="daily" title="Daily" trailing="08:00" />`}
        >
          <RadioGroup defaultValue="daily" aria-label="Summary schedule" className="w-full max-w-96 gap-2">
            <RadioCard value="off" title="Off" trailing="Never" />
            <RadioCard value="daily" title="Daily" trailing="08:00" />
            <RadioCard
              value="twice"
              title="Twice a day"
              description="Morning and evening windows"
              trailing="08:00, 18:00"
            />
            <RadioCard
              value="custom"
              title="A custom schedule that follows each teammate across time zones"
              description="Long titles truncate; the description wraps onto as many lines as it needs to explain the choice."
              trailing="Custom"
            />
          </RadioGroup>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
