import { useCallback, useState } from "react"

import { Button } from "@envoyos/tide-ui/button"
import { ease } from "@envoyos/tide-ui/lib/motion"
import { MorphHeight, MorphSwap } from "@envoyos/tide-ui/morph"
import { PlusIcon, UsersIcon } from "lucide-react"
import { TextMorph } from "torph/react"

import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Text morph",
  group: "Display",
  order: 1,
  lead: "Animates text changes letter by letter.",
  uses: ["torph"]
}

const EASE = `cubic-bezier(${ease.snappy.join(", ")})`
const SPRING = { stiffness: 260, damping: 22 } as const

const LABELS = ["Continue", "Confirm", "Confirm the order", "Done"] as const
const STATUSES = ["Pending", "Confirmed", "Shipped", "Delivered", "Returned"] as const

function Labels() {
  const [index, setIndex] = useState(0)
  const next = useCallback(() => setIndex((value) => (value + 1) % LABELS.length), [])
  return (
    <Button className="min-w-[200px]" onClick={next}>
      <TextMorph ease={EASE} duration={420}>
        {LABELS[index] ?? LABELS[0]}
      </TextMorph>
    </Button>
  )
}

function Counter() {
  const [count, setCount] = useState(24)
  const add = useCallback(() => setCount((value) => value + 1), [])
  const addMany = useCallback(() => setCount((value) => value + 97), [])
  return (
    <div className="flex flex-col items-center gap-4">
      <span className="font-display text-[56px] leading-none font-semibold tracking-[-0.04em] tabular">
        <TextMorph ease={SPRING}>{count.toLocaleString("en")}</TextMorph>
      </span>
      <span className="flex items-center gap-1.5 text-fg-muted">
        <UsersIcon aria-hidden="true" className="size-4 text-icon" />
        active users
      </span>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={add}>
          <PlusIcon aria-hidden="true" />
          Add one
        </Button>
        <Button variant="secondary" onClick={addMany}>
          <PlusIcon aria-hidden="true" />
          Add 97
        </Button>
      </div>
    </div>
  )
}

function Status() {
  const [index, setIndex] = useState(0)
  const next = useCallback(() => setIndex((value) => (value + 1) % STATUSES.length), [])
  return (
    <button
      type="button"
      onClick={next}
      className="inline-flex h-10 items-center rounded-full bg-bg px-4 font-semibold shadow-card press focus-ring dark:bg-bg-2"
    >
      <TextMorph
        ease={EASE}
      >
        {`The order is ${(STATUSES[index] ?? STATUSES[0]).toLowerCase()}`}
      </TextMorph>
    </button>
  )
}

const STEPS = [
  { title: "Pick a workspace", body: "Which workspace should this project live in?" },
  {
    title: "Choose a plan",
    body: "Free, Team or Enterprise. You can change it later from the workspace settings."
  },
  { title: "Done", body: "Your project is ready. Invite your team to get started." }
] as const

function Tray() {
  const [step, setStep] = useState(0)
  const [direction, setDirection] = useState(1)
  const back = useCallback(() => {
    setDirection(-1)
    setStep((value) => Math.max(0, value - 1))
  }, [])
  const next = useCallback(() => {
    setDirection(1)
    setStep((value) => (value + 1) % STEPS.length)
  }, [])
  const current = STEPS[step] ?? STEPS[0]
  return (
    <div className="flex w-full max-w-[340px] flex-col gap-4">
      <div className="rounded-2xl bg-bg shadow-card dark:bg-bg-2">
        <MorphHeight>
          <MorphSwap id={step} direction={direction} className="flex flex-col gap-1.5 p-5">
            <span className="text-[17px] leading-6 font-semibold">{current.title}</span>
            <p className="m-0 text-[15px] leading-[22px] text-fg-muted">{current.body}</p>
          </MorphSwap>
        </MorphHeight>
      </div>
      <div className="flex justify-between gap-2">
        <Button variant="secondary" onClick={back} disabled={step === 0}>
          Back
        </Button>
        <Button onClick={next}>
          {step === STEPS.length - 1 ? "Start over" : "Next"}
        </Button>
      </div>
    </div>
  )
}

const PROPS = [
  { name: "children", type: "string", description: "The text. Change it and the morph runs." },
  {
    name: "duration",
    type: "number",
    default: "400",
    description: "Milliseconds. Ignored with a spring."
  },
  {
    name: "ease",
    type: "string | { stiffness, damping, mass }",
    default: "cubic-bezier(0.19, 1, 0.22, 1)",
    description: "A CSS curve or a spring."
  },
  {
    name: "respectReducedMotion",
    type: "boolean",
    default: "true",
    description: "Swap instantly under reduced motion."
  },
  { name: "as", type: "string", default: "\"span\"", description: "Element to render." }
] as const

export default function TextMorphPage() {
  return (
    <>
      <Section title="Button labels">
        <Preview code={`<TextMorph ease="cubic-bezier(0.19, 1, 0.22, 1)">{label}</TextMorph>`}>
          <Labels />
        </Preview>
      </Section>

      <Section title="Counters">
        <Preview
          height="lg"
          code={`<TextMorph ease={{ stiffness: 260, damping: 22 }}>{count}</TextMorph>`}
        >
          <Counter />
        </Preview>
      </Section>

      <Section title="Status text">
        <Preview code={`<TextMorph>{\`The order is \${status}\`}</TextMorph>`}>
          <Status />
        </Preview>
      </Section>

      <Section title="Height and swap">
        <Preview
          height="lg"
          code={`<MorphHeight>\n  <MorphSwap id={step} direction={direction}>…</MorphSwap>\n</MorphHeight>`}
        >
          <Tray />
        </Preview>
      </Section>

      <Note>
        Keep the accessible name equal to the text on screen. TextMorph renders the final string for screen readers.
      </Note>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
