import { useState } from "react"

import {
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  BoldIcon,
  HeartIcon,
  ItalicIcon,
  PinIcon,
  StarIcon,
  UnderlineIcon
} from "@envoyos/ui/icons"
import { cn } from "@envoyos/ui/lib/cn"
import { Toggle, ToggleIcon } from "@envoyos/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@envoyos/ui/toggle-group"

import { Note, Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import { PROJECTS } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Toggle",
  group: "Forms",
  order: 12,
  lead: "A button that stays pressed.",
  uses: ["@ui-sdk/react/toggle", "web-haptics"]
}

const ALIGN_CLASS = { left: "text-left", center: "text-center", right: "text-right" } as const

const isAlign = (value: string | undefined): value is keyof typeof ALIGN_CLASS =>
  value === "left" || value === "center" || value === "right"

function TextControls() {
  const [align, setAlign] = useState<Array<string>>(["left"])
  const [styles, setStyles] = useState<Array<string>>(["bold"])
  const current = align[0]

  return (
    <div className="flex w-full max-w-[420px] flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup value={align} onValueChange={setAlign} deselectable={false} aria-label="Alignment">
          <ToggleGroupItem value="left" aria-label="Align left">
            <ToggleIcon>
              <AlignLeftIcon />
            </ToggleIcon>
          </ToggleGroupItem>
          <ToggleGroupItem value="center" aria-label="Align center">
            <ToggleIcon>
              <AlignCenterIcon />
            </ToggleIcon>
          </ToggleGroupItem>
          <ToggleGroupItem value="right" aria-label="Align right">
            <ToggleIcon>
              <AlignRightIcon />
            </ToggleIcon>
          </ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup multiple value={styles} onValueChange={setStyles} aria-label="Text style">
          <ToggleGroupItem value="bold" aria-label="Bold">
            <ToggleIcon>
              <BoldIcon />
            </ToggleIcon>
          </ToggleGroupItem>
          <ToggleGroupItem value="italic" aria-label="Italic">
            <ToggleIcon>
              <ItalicIcon />
            </ToggleIcon>
          </ToggleGroupItem>
          <ToggleGroupItem value="underline" aria-label="Underline">
            <ToggleIcon>
              <UnderlineIcon />
            </ToggleIcon>
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <p
        className={cn(
          "rounded-lg bg-bg-2 px-4 py-3 text-[15px] leading-[22px] text-fg shadow-hairline",
          isAlign(current) ? ALIGN_CLASS[current] : undefined,
          styles.includes("bold") && "font-semibold",
          styles.includes("italic") && "italic",
          styles.includes("underline") && "underline underline-offset-4"
        )}
      >
        The launch moves to Thursday so the team can finish the onboarding emails.
      </p>
    </div>
  )
}

function LikeButton() {
  const [liked, setLiked] = useState(false)
  return (
    <Toggle variant="fill" tone="danger" pressed={liked} onPressedChange={setLiked}>
      <ToggleIcon>
        <HeartIcon />
      </ToggleIcon>
      <span className="sr-only">Like</span>
      <span className="tabular">{liked ? 25 : 24}</span>
    </Toggle>
  )
}

const STARRED = PROJECTS.slice(0, 3)

function StarredProjects() {
  return (
    <ul className="w-full max-w-[360px] overflow-hidden rounded-xl shadow-hairline">
      {STARRED.map((project, index) => (
        <li
          key={project.id}
          className="flex h-14 items-center gap-3 ps-4 pe-2 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-semibold">{project.name}</span>
            <span className="truncate text-[13px] text-fg-muted">{project.description}</span>
          </span>
          <Toggle
            variant="fill"
            tone="warning"
            size="sm"
            defaultPressed={index === 0}
            aria-label={`Star ${project.name}`}
          >
            <ToggleIcon>
              <StarIcon />
            </ToggleIcon>
          </Toggle>
        </li>
      ))}
    </ul>
  )
}

const PROPS = [
  {
    name: "pressed / defaultPressed",
    type: "boolean",
    description: "Controlled or starting state."
  },
  {
    name: "onPressedChange",
    type: "(pressed, details) => void",
    description: "Also plays a selection haptic."
  },
  {
    name: "variant",
    type: "\"ghost\" | \"outline\" | \"solid\" | \"fill\"",
    default: "\"ghost\"",
    description: "How the pressed state shows. Fill fills the icon in."
  },
  {
    name: "tone",
    type: "\"accent\" | \"danger\" | \"warning\"",
    default: "\"accent\"",
    description: "The colour of a fill toggle's icon."
  },
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "24, 32 or 40px on desktop, from the --control-* scale."
  },
  {
    name: "ToggleGroup multiple",
    type: "boolean",
    default: "false",
    description: "Allow several pressed at once."
  },
  {
    name: "ToggleGroup value / defaultValue",
    type: "string[]",
    description: "The pressed toggles' values."
  }
] as const

export default function TogglePage() {
  return (
    <>
      <Section title="Variants">
        <Preview
          code={`<Toggle><ToggleIcon><StarIcon /></ToggleIcon>Favourite</Toggle>\n<Toggle variant="outline" />\n<Toggle variant="solid" />\n<Toggle variant="fill" tone="danger" />`}
        >
          <Specimen label="ghost">
            <Toggle defaultPressed>
              <ToggleIcon>
                <StarIcon />
              </ToggleIcon>
              Favourite
            </Toggle>
          </Specimen>
          <Specimen label="outline">
            <Toggle variant="outline" defaultPressed>
              <ToggleIcon>
                <PinIcon />
              </ToggleIcon>
              Pinned
            </Toggle>
          </Specimen>
          <Specimen label="solid">
            <Toggle variant="solid" defaultPressed>
              Live only
            </Toggle>
          </Specimen>
          <Specimen label="fill">
            <Toggle variant="fill" tone="danger" defaultPressed>
              <ToggleIcon>
                <HeartIcon />
              </ToggleIcon>
              Liked
            </Toggle>
          </Specimen>
          <Specimen label="disabled">
            <Toggle disabled>Locked</Toggle>
          </Specimen>
        </Preview>
      </Section>

      <Section title="Off">
        <Preview code={`<Toggle variant="outline">Pinned</Toggle>`}>
          <Specimen label="ghost">
            <Toggle>
              <ToggleIcon>
                <StarIcon />
              </ToggleIcon>
              Favourite
            </Toggle>
          </Specimen>
          <Specimen label="outline">
            <Toggle variant="outline">
              <ToggleIcon>
                <PinIcon />
              </ToggleIcon>
              Pinned
            </Toggle>
          </Specimen>
          <Specimen label="solid">
            <Toggle variant="solid">Live only</Toggle>
          </Specimen>
          <Specimen label="fill">
            <Toggle variant="fill" tone="danger">
              <ToggleIcon>
                <HeartIcon />
              </ToggleIcon>
              Liked
            </Toggle>
          </Specimen>
          <Specimen label="disabled on">
            <Toggle variant="outline" disabled defaultPressed>
              Locked
            </Toggle>
          </Specimen>
        </Preview>
      </Section>

      <Section
        title="Fill"
        lead="Outlined when off, filled in its tone when on."
      >
        <Preview
          code={`<Toggle variant="fill" tone="danger" pressed={liked} onPressedChange={setLiked}>
  <ToggleIcon><HeartIcon /></ToggleIcon>
  <span className="sr-only">Like</span>
  {liked ? 25 : 24}
</Toggle>

<Toggle variant="fill" tone="warning" size="sm" aria-label="Star Website">
  <ToggleIcon><StarIcon /></ToggleIcon>
</Toggle>`}
        >
          <LikeButton />
          <StarredProjects />
        </Preview>
      </Section>

      <Section title="Icon only">
        <Preview
          code={`<Toggle size="sm" aria-label="Bold"><ToggleIcon><BoldIcon /></ToggleIcon></Toggle>`}
        >
          {(["sm", "md", "lg"] as const).map((size) => (
            <Specimen key={size} label={size}>
              <Toggle size={size} defaultPressed={size === "md"} aria-label="Favourite">
                <ToggleIcon>
                  <StarIcon />
                </ToggleIcon>
              </Toggle>
            </Specimen>
          ))}
        </Preview>
      </Section>

      <Section title="Group">
        <Preview
          code={`const [align, setAlign] = useState(["left"])
const [styles, setStyles] = useState(["bold"])

<ToggleGroup value={align} onValueChange={setAlign} deselectable={false}>…</ToggleGroup>
<ToggleGroup multiple value={styles} onValueChange={setStyles}>…</ToggleGroup>`}
        >
          <TextControls />
        </Preview>
        <Note tone="do">
          Import ToggleGroup and ToggleGroupItem from @envoyos/ui/toggle-group. Use a ToggleGroup for formatting
          toggles, and a SegmentedControl to pick one choice from two to five.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
