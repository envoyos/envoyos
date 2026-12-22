import { useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import {
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  BoldIcon,
  HeartIcon,
  ItalicIcon,
  LayoutGridIcon,
  ListIcon,
  StarIcon,
  ThumbsUpIcon,
  UnderlineIcon
} from "@envoyos/ui/icons"
import { ToggleGroup, ToggleGroupItem } from "@envoyos/ui/toggle-group"

import { Note, Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import { avatar, PROJECTS, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Toggle group",
  group: "Forms",
  order: 13,
  lead: "Toggles that share one value.",
  uses: ["@ui-sdk/react/toggle", "web-haptics"]
}

const VARIANTS = ["ghost", "outline", "solid"] as const
const SIZES = ["sm", "md", "lg"] as const
const LEFT = ["left"]
const BOLD = ["bold", "italic"]
const WEEK = ["mon", "wed", "fri"]
const DAYS = [
  ["mon", "Mon"],
  ["tue", "Tue"],
  ["wed", "Wed"],
  ["thu", "Thu"],
  ["fri", "Fri"]
] as const

function Alignment({ variant, size }: {
  readonly variant: (typeof VARIANTS)[number]
  readonly size: (typeof SIZES)[number]
}) {
  return (
    <ToggleGroup variant={variant} size={size} defaultValue={LEFT} aria-label="Alignment">
      <ToggleGroupItem value="left" aria-label="Align left">
        <AlignLeftIcon aria-hidden="true" />
      </ToggleGroupItem>
      <ToggleGroupItem value="center" aria-label="Align center">
        <AlignCenterIcon aria-hidden="true" />
      </ToggleGroupItem>
      <ToggleGroupItem value="right" aria-label="Align right">
        <AlignRightIcon aria-hidden="true" />
      </ToggleGroupItem>
    </ToggleGroup>
  )
}

const OWNERS = new Map(TEAM.map((member) => [member.username, member.name]))
const SHOWN = PROJECTS.slice(0, 4)

function ViewSwitch() {
  const [view, setView] = useState<Array<string>>(["grid"])
  const grid = view[0] === "grid"
  return (
    <div className="flex w-full max-w-[440px] flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[15px] font-semibold">Projects</span>
        <ToggleGroup variant="outline" value={view} onValueChange={setView} deselectable={false} aria-label="View">
          <ToggleGroupItem value="grid">
            <LayoutGridIcon aria-hidden="true" />
            Grid
          </ToggleGroupItem>
          <ToggleGroupItem value="list">
            <ListIcon aria-hidden="true" />
            List
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <ul className={grid ? "grid grid-cols-2 gap-2" : "overflow-hidden rounded-xl shadow-hairline"}>
        {SHOWN.map((project) => {
          const owner = OWNERS.get(project.owner) ?? project.owner
          return grid ?
            (
              <li key={project.id} className="flex flex-col gap-3 rounded-xl bg-bg-2 p-3 shadow-hairline">
                <Avatar size="sm" name={owner} src={avatar(project.owner)} />
                <span className="flex flex-col">
                  <span className="text-sm font-semibold">{project.name}</span>
                  <span className="truncate text-[13px] text-fg-muted">{project.description}</span>
                </span>
              </li>
            ) :
            (
              <li
                key={project.id}
                className="flex h-12 items-center gap-3 px-3 text-sm [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
              >
                <Avatar size="xs" name={owner} src={avatar(project.owner)} />
                <span className="font-medium">{project.name}</span>
                <span className="ms-auto text-[13px] text-fg-subtle">{project.updated}</span>
              </li>
            )
        })}
      </ul>
    </div>
  )
}

function WorkingDays() {
  const [days, setDays] = useState<Array<string>>(WEEK)
  const names = DAYS.filter(([value]) => days.includes(value)).map(([, label]) => label)
  const summary = names.length === 0 ?
    "Never repeats" :
    names.length === 1 ?
    `Repeats every ${names[0]}` :
    `Repeats every ${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
  return (
    <div className="flex flex-col items-center gap-2">
      <ToggleGroup multiple variant="solid" value={days} onValueChange={setDays} aria-label="Working days">
        {DAYS.map(([value, label]) => <ToggleGroupItem key={value} value={value}>{label}</ToggleGroupItem>)}
      </ToggleGroup>
      <span className="text-[13px] text-fg-muted" aria-live="polite">{summary}</span>
    </div>
  )
}

const REACTIONS = [
  { value: "love", label: "Love", Icon: HeartIcon, tone: "danger", count: 12 },
  { value: "star", label: "Star", Icon: StarIcon, tone: "warning", count: 4 },
  { value: "agree", label: "Agree", Icon: ThumbsUpIcon, tone: "accent", count: 7 }
] as const
const LOVED = ["love"]

function Reactions() {
  const [picked, setPicked] = useState<Array<string>>(LOVED)
  return (
    <ToggleGroup multiple variant="fill" value={picked} onValueChange={setPicked} aria-label="Reactions">
      {REACTIONS.map(({ Icon, count, label, tone, value }) => (
        <ToggleGroupItem key={value} value={value} tone={tone}>
          <Icon aria-hidden="true" />
          <span className="sr-only">{label}</span>
          <span className="tabular">{picked.includes(value) ? count + 1 : count}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

const PROPS = [
  {
    name: "multiple",
    type: "boolean",
    default: "false",
    description: "Allow several pressed at once."
  },
  { name: "value / defaultValue", type: "string[]", description: "The pressed items' values." },
  { name: "onValueChange", type: "(value, details) => void", description: "Also plays a selection haptic." },
  {
    name: "variant",
    type: "\"ghost\" | \"outline\" | \"solid\" | \"fill\"",
    default: "\"ghost\"",
    description: "How the items look. Fill fills the icon in."
  },
  {
    name: "tone",
    type: "\"accent\" | \"danger\" | \"warning\"",
    default: "\"accent\"",
    description: "The colour of a fill item's icon; also on one item."
  },
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "Item height: 24, 32 or 40px on desktop, from the --control-* scale."
  },
  {
    name: "orientation",
    type: "\"horizontal\" | \"vertical\"",
    default: "\"horizontal\"",
    description: "Which arrow keys move between items."
  },
  { name: "disabled", type: "boolean", description: "On the group or on one item." },
  { name: "deselectable", type: "boolean", description: "Whether pressing the only pressed item releases it." }
] as const

export default function ToggleGroupPage() {
  return (
    <>
      <Section title="Variants and sizes">
        <Preview
          height="lg"
          code={`<ToggleGroup variant="outline" defaultValue={["left"]} aria-label="Alignment">
  <ToggleGroupItem value="left" aria-label="Align left"><AlignLeftIcon /></ToggleGroupItem>
  …
</ToggleGroup>`}
        >
          {/* One row per size, so the labels line up although outline bars are shorter than wells. */}
          <div className="grid grid-cols-1 items-end justify-items-center gap-x-6 gap-y-5 sm:grid-cols-3">
            {SIZES.flatMap((size) =>
              VARIANTS.map((variant) => (
                <Specimen key={`${variant}-${size}`} label={`${variant}, ${size}`}>
                  <Alignment variant={variant} size={size} />
                </Specimen>
              ))
            )}
          </div>
        </Preview>
        <Note tone="do">
          Use a ToggleGroup for formatting toggles, like bold and italic. To pick one choice from two to five, use a
          SegmentedControl.
        </Note>
      </Section>

      <Section title="Multiple">
        <Preview
          code={`<ToggleGroup multiple defaultValue={["bold", "italic"]}>…</ToggleGroup>\n<ToggleGroup multiple variant="solid" value={days} onValueChange={setDays}>…</ToggleGroup>`}
        >
          <ToggleGroup multiple defaultValue={BOLD} aria-label="Text style">
            <ToggleGroupItem value="bold" aria-label="Bold">
              <BoldIcon aria-hidden="true" />
            </ToggleGroupItem>
            <ToggleGroupItem value="italic" aria-label="Italic">
              <ItalicIcon aria-hidden="true" />
            </ToggleGroupItem>
            <ToggleGroupItem value="underline" aria-label="Underline">
              <UnderlineIcon aria-hidden="true" />
            </ToggleGroupItem>
          </ToggleGroup>
          <WorkingDays />
        </Preview>
      </Section>

      <Section title="Fill" lead="Each icon fills in its tone when picked.">
        <Preview
          code={`<ToggleGroup multiple variant="fill" value={picked} onValueChange={setPicked} aria-label="Reactions">
  <ToggleGroupItem value="love" tone="danger">
    <HeartIcon />
    <span className="sr-only">Love</span>
    {picked.includes("love") ? 13 : 12}
  </ToggleGroupItem>
  …
</ToggleGroup>`}
        >
          <Reactions />
        </Preview>
      </Section>

      <Section title="With text, controlled">
        <Preview
          code={`const [view, setView] = useState(["grid"])\n<ToggleGroup variant="outline" value={view} onValueChange={setView} deselectable={false}>…`}
        >
          <ViewSwitch />
        </Preview>
      </Section>

      <Section title="Vertical and disabled">
        <Preview>
          <Specimen label="vertical, outline">
            <ToggleGroup variant="outline" orientation="vertical" defaultValue={LEFT} aria-label="Alignment">
              <ToggleGroupItem value="left">Left</ToggleGroupItem>
              <ToggleGroupItem value="center">Center</ToggleGroupItem>
              <ToggleGroupItem value="right">Right</ToggleGroupItem>
            </ToggleGroup>
          </Specimen>
          <Specimen label="group disabled">
            <ToggleGroup disabled defaultValue={LEFT} aria-label="Alignment">
              <ToggleGroupItem value="left" aria-label="Align left">
                <AlignLeftIcon aria-hidden="true" />
              </ToggleGroupItem>
              <ToggleGroupItem value="center" aria-label="Align center">
                <AlignCenterIcon aria-hidden="true" />
              </ToggleGroupItem>
            </ToggleGroup>
          </Specimen>
          <Specimen label="one item disabled">
            <ToggleGroup variant="outline" defaultValue={LEFT} aria-label="Alignment">
              <ToggleGroupItem value="left">Left</ToggleGroupItem>
              <ToggleGroupItem value="center" disabled>
                Center
              </ToggleGroupItem>
              <ToggleGroupItem value="right">Right</ToggleGroupItem>
            </ToggleGroup>
          </Specimen>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
