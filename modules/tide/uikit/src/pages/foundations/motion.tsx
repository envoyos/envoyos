import { useCallback, useState } from "react"

import { Button } from "@envoyos/tide-ui/button"
import { spring } from "@envoyos/tide-ui/lib/motion"
import { MorphHeight, MorphSwap } from "@envoyos/tide-ui/morph"
import {
  Building2Icon,
  CalendarIcon,
  CalendarRangeIcon,
  CheckIcon,
  ChevronLeftIcon,
  type LucideIcon,
  UserIcon,
  UsersIcon
} from "lucide-react"
import { AnimatePresence, motion } from "motion/react"

import { Replay } from "../../docs/foundations-demo.tsx"
import { springOvershoot, Track } from "../../docs/foundations-track.tsx"
import { CodeBlock, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Motion",
  group: "Motion",
  order: 1,
  lead: "Motion shows where things came from and where they went.",
  uses: ["motion", "torph"]
}

const PRINCIPLES = [
  {
    title: "Simplicity",
    body: "One action per view. Dialogs open over the page instead of replacing it."
  },
  {
    title: "Fluidity",
    body: "Things that stay on screen move between states instead of jumping."
  },
  {
    title: "Delight",
    body: "The rarer the moment, the bigger the reaction. Everyday actions stay quiet."
  }
] as const

const DURATION_COLUMNS = ["Token", "Duration", "Curve", "Used for"] as const

const DURATIONS = [
  {
    name: "instant",
    type: "100ms",
    default: "menus",
    description: "Menus and tooltips."
  },
  {
    name: "fast",
    type: "150ms",
    default: "fades",
    description: "Backdrops, exits and colour changes."
  },
  { name: "base", type: "220ms", default: "swift", description: "Toggles, popovers and toasts." },
  { name: "slow", type: "300ms", default: "swift", description: "Dialogs and sheets." },
  {
    name: "morph",
    type: "400ms",
    default: "snappy",
    description: "Height changes and page swaps."
  },
  {
    name: "reveal",
    type: "800ms",
    default: "overshoot",
    description: "Rare moments, like a goal reached."
  }
] as const

const SPRINGS = [
  { name: "snappy", value: spring.snappy, use: "Sliding pills, active indicators" },
  { name: "smooth", value: spring.smooth, use: "Panels and drawers" },
  { name: "bouncy", value: spring.bouncy, use: "Badges and checks landing" }
] as const

function SpringLane({ name, value, use }: (typeof SPRINGS)[number]) {
  const [on, setOn] = useState(false)
  const toggle = useCallback(() => setOn((current) => !current), [])
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Play ${name} spring`}
      className="flex w-full flex-col gap-2.5 rounded-xl p-3 text-left focus-ring"
    >
      <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
        <span className="font-semibold text-fg">{name}</span>
        <span className="text-[13px] text-fg-muted">{use}</span>
      </span>
      <Track
        on={on}
        transition={value}
        before={springOvershoot(value)}
        after={springOvershoot(value)}
        className="w-full max-w-[400px] bg-bg shadow-hairline"
        ballClassName="bg-accent"
      />
    </button>
  )
}

interface Choice {
  readonly id: string
  readonly Icon: LucideIcon
  readonly title: string
  readonly detail: string
  readonly price: string
}

const STEPS: ReadonlyArray<
  { readonly title: string; readonly action: string; readonly choices: ReadonlyArray<Choice> }
> = [
  {
    title: "Choose a plan",
    action: "Continue",
    choices: [
      { id: "personal", Icon: UserIcon, title: "Personal", detail: "One seat, unlimited projects", price: "$8" },
      { id: "team", Icon: UsersIcon, title: "Team", detail: "Up to 20 seats, shared workspaces", price: "$24" },
      {
        id: "enterprise",
        Icon: Building2Icon,
        title: "Enterprise",
        detail: "SSO, audit logs and support",
        price: "Custom"
      }
    ]
  },
  {
    title: "Billing",
    action: "Confirm",
    choices: [
      { id: "monthly", Icon: CalendarIcon, title: "Monthly", detail: "Cancel any time", price: "$24/mo" },
      { id: "yearly", Icon: CalendarRangeIcon, title: "Yearly", detail: "Two months free", price: "$240/yr" }
    ]
  }
]

// ConnectKit's heading: the title sits outside the pages and crossfades on its own.
const TITLE_IN = { opacity: 0 } as const
const TITLE_SHOWN = { opacity: 1 } as const
const TITLE_TRANSITION = { duration: 0.17 } as const

function ChoiceRow({ choice, selected, onSelect }: {
  readonly choice: Choice
  readonly selected: boolean
  readonly onSelect: (id: string) => void
}) {
  const select = useCallback(() => onSelect(choice.id), [choice.id, onSelect])
  const { Icon } = choice
  return (
    <li className="[&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]">
      <button
        type="button"
        aria-pressed={selected}
        onClick={select}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-hover focus-ring"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-bg-3 text-icon-strong">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium text-fg">{choice.title}</span>
          <span className="truncate text-[13px] text-fg-muted">{choice.detail}</span>
        </span>
        <span className="text-sm font-medium text-fg tabular">{choice.price}</span>
        <span
          className={`grid size-5 shrink-0 place-items-center rounded-full transition-colors ${
            selected ? "bg-accent-solid text-white" : "shadow-[inset_0_0_0_1.5px_var(--color-border-strong)]"
          }`}
        >
          {selected ? <CheckIcon className="size-3" strokeWidth={3} aria-hidden="true" /> : null}
        </span>
      </button>
    </li>
  )
}

function MorphDemo() {
  const [step, setStep] = useState(0)
  const [direction, setDirection] = useState(1)
  const [chosen, setChosen] = useState<ReadonlyArray<string>>(["team", "yearly"])
  const forward = useCallback(() => {
    setDirection(1)
    setStep((value) => (value + 1) % STEPS.length)
  }, [])
  const back = useCallback(() => {
    setDirection(-1)
    setStep((value) => Math.max(0, value - 1))
  }, [])
  const choose = useCallback(
    (id: string) => setChosen((current) => current.map((value, index) => (index === step ? id : value))),
    [step]
  )
  const current = STEPS[step]
  if (current === undefined) return null
  return (
    <div className="w-[420px] max-w-full overflow-hidden rounded-2xl bg-bg shadow-hairline">
      <div className="relative flex h-14 items-center justify-between px-3">
        <AnimatePresence initial={false}>
          {step > 0 ?
            (
              <motion.span
                key="back"
                initial={TITLE_IN}
                animate={TITLE_SHOWN}
                exit={TITLE_IN}
                transition={TITLE_TRANSITION}
              >
                <Button variant="ghost" size="icon-sm" aria-label="Back" onClick={back}>
                  <ChevronLeftIcon aria-hidden="true" />
                </Button>
              </motion.span>
            ) :
            null}
        </AnimatePresence>
        <AnimatePresence initial={false}>
          <motion.p
            key={current.title}
            initial={TITLE_IN}
            animate={TITLE_SHOWN}
            exit={TITLE_IN}
            transition={TITLE_TRANSITION}
            className="pointer-events-none absolute inset-x-14 text-center text-[17px] font-semibold"
          >
            {current.title}
          </motion.p>
        </AnimatePresence>
        <span className="ms-auto pe-2 text-[13px] text-fg-subtle tabular">
          {step + 1} of {STEPS.length}
        </span>
      </div>
      <MorphHeight>
        <MorphSwap id={step} direction={direction}>
          <div className="flex flex-col gap-4 px-5 pt-1 pb-5">
            <ul className="overflow-hidden rounded-xl shadow-hairline">
              {current.choices.map((choice) => (
                <ChoiceRow
                  key={choice.id}
                  choice={choice}
                  selected={chosen[step] === choice.id}
                  onSelect={choose}
                />
              ))}
            </ul>
            <Button block size="lg" onClick={forward}>
              {current.action}
            </Button>
          </div>
        </MorphSwap>
      </MorphHeight>
    </div>
  )
}

const POP = { initial: { opacity: 0, scale: 0.4 }, animate: { opacity: 1, scale: 1 } } as const
const POP_TRANSITIONS = [
  { duration: 0.8, ease: [0.175, 0.885, 0.32, 1.275], delay: 0.1 },
  { duration: 0.8, ease: [0.175, 0.885, 0.32, 1.275], delay: 0.2 },
  { duration: 0.8, ease: [0.175, 0.885, 0.32, 1.275], delay: 0.3 }
] as const
const DOT_COLOURS = ["bg-sky", "bg-sun", "bg-leaf"] as const

export default function MotionPage() {
  return (
    <>
      <Section title="Principles">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {PRINCIPLES.map((principle) => (
            <div key={principle.title} className="flex flex-col gap-2 rounded-2xl bg-bg p-5 shadow-hairline">
              <span className="font-display text-[22px] font-medium tracking-[-0.02em] text-fg">
                {principle.title}
              </span>
              <p className="text-[15px] leading-[22px] text-fg-muted">{principle.body}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section
        title="Morph"
        lead="The title crossfades on its own while the pages scale past each other and the height follows."
      >
        <Preview
          stage="tinted"
          height="lg"
          code={`<AnimatePresence initial={false}>
  <motion.p key={title} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.17 }}>
    {title}
  </motion.p>
</AnimatePresence>

<MorphHeight>
  <MorphSwap id={step} direction={forward ? 1 : -1}>
    …
  </MorphSwap>
</MorphHeight>`}
        >
          <MorphDemo />
        </Preview>
      </Section>

      <Section title="Springs" lead="For things you drag or interrupt. Press a lane, then press again mid-flight.">
        <Preview stage="tinted" height="sm">
          <div className="flex w-full flex-col gap-1">
            {SPRINGS.map((lane) => <SpringLane key={lane.name} {...lane} />)}
          </div>
        </Preview>
      </Section>

      <Section title="Pop" lead="Overshoot for arrivals worth noticing.">
        <Preview stage="tinted">
          <Replay>
            {POP_TRANSITIONS.map((transition, index) => (
              <motion.span
                key={DOT_COLOURS[index]}
                {...POP}
                transition={transition}
                className={`size-14 rounded-full ${DOT_COLOURS[index] ?? ""}`}
              />
            ))}
          </Replay>
        </Preview>
      </Section>

      <Section title="Durations">
        <PropsTable rows={DURATIONS} columns={DURATION_COLUMNS} />
      </Section>

      <Section title="Reduced motion" lead="Every component respects prefers-reduced-motion.">
        <CodeBlock
          code={`const reduced = useReducedMotion();\n<motion.div transition={reduced ? { duration: 0 } : transition.morph} />`}
        />
      </Section>
    </>
  )
}
