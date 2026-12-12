import { type ReactNode, useCallback, useState } from "react"

import { Button } from "@envoyos/tide-ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@envoyos/tide-ui/dialog"
import { MorphSwap } from "@envoyos/tide-ui/morph"
import { RadioCard, RadioGroup } from "@envoyos/tide-ui/radio-group"
import { toast } from "@envoyos/tide-ui/toast"
import { BuildingIcon, ChevronLeftIcon, FactoryIcon, StoreIcon } from "lucide-react"

interface Choice {
  readonly value: string
  readonly title: string
  readonly description: string
  readonly trailing?: string
}

type Key = "workspace" | "plan" | "billing"

const STEPS: ReadonlyArray<
  { readonly key: Key; readonly title: string; readonly description: string; readonly choices: ReadonlyArray<Choice> }
> = [
  {
    key: "workspace",
    title: "Choose a workspace",
    description: "Projects and members live in a workspace.",
    choices: [
      { value: "Acme Inc.", title: "Acme Inc.", description: "12 members, 8 projects" },
      { value: "Globex", title: "Globex", description: "4 members, 3 projects" },
      { value: "Initech", title: "Initech", description: "Just you so far" }
    ]
  },
  {
    key: "plan",
    title: "Pick a plan",
    description: "Change it any time from billing.",
    choices: [
      { value: "Free", title: "Free", description: "Up to 3 projects", trailing: "$0" },
      { value: "Pro", title: "Pro", description: "Unlimited projects", trailing: "$20" },
      { value: "Team", title: "Team", description: "Roles and audit log", trailing: "$40" }
    ]
  },
  {
    key: "billing",
    title: "How often to bill",
    description: "Prices are per seat.",
    choices: [
      { value: "Monthly", title: "Monthly", description: "Cancel any time" },
      { value: "Yearly", title: "Yearly", description: "Two months free" }
    ]
  }
]

const ICONS: Record<string, ReactNode> = {
  "Acme Inc.": <BuildingIcon aria-hidden="true" className="size-5 text-icon" />,
  Globex: <FactoryIcon aria-hidden="true" className="size-5 text-icon" />,
  Initech: <StoreIcon aria-hidden="true" className="size-5 text-icon" />
}

const FIRST: Record<Key, string> = { workspace: "Acme Inc.", plan: "Pro", billing: "Monthly" }

/** A multi-step tray: each step is a real choice, and the review step reads them back. */
export function WorkspaceSetupDialog() {
  const [step, setStep] = useState(0)
  const [direction, setDirection] = useState(1)
  const [answers, setAnswers] = useState(FIRST)
  const current = STEPS[step]
  const review = step === STEPS.length

  const back = useCallback(() => {
    setDirection(-1)
    setStep((value) => Math.max(0, value - 1))
  }, [])
  const forward = useCallback(() => {
    setDirection(1)
    setStep((value) => Math.min(STEPS.length, value + 1))
  }, [])
  const reset = useCallback((open: boolean) => {
    if (!open) {
      setStep(0)
      setAnswers(FIRST)
    }
  }, [])
  const choose = useCallback(
    (value: unknown) => {
      if (current && typeof value === "string") {
        setAnswers((previous) => ({ ...previous, [current.key]: value }))
      }
    },
    [current]
  )
  const create = useCallback(() => {
    toast.success("Workspace ready", {
      description: `${answers.workspace} on ${answers.plan}, billed ${answers.billing.toLowerCase()}`
    })
  }, [answers])

  return (
    <Dialog onOpenChangeComplete={reset}>
      <DialogTrigger>Set up workspace</DialogTrigger>
      <DialogContent>
        {step > 0 ?
          (
            <button
              type="button"
              aria-label="Back"
              onClick={back}
              className="absolute top-3 left-3 z-10 grid size-8 place-items-center rounded-full text-icon transition-[background-color,color,scale] duration-150 hover:bg-hover hover:text-fg active:scale-90 focus-ring"
            >
              <ChevronLeftIcon className="size-[18px]" aria-hidden="true" />
            </button>
          ) :
          null}
        <MorphSwap id={step} direction={direction}>
          {current ?
            (
              <>
                <DialogHeader>
                  <DialogTitle>{current.title}</DialogTitle>
                  <DialogDescription>{current.description}</DialogDescription>
                </DialogHeader>
                <DialogBody>
                  <RadioGroup value={answers[current.key]} onValueChange={choose} aria-label={current.title}>
                    {current.choices.map((choice) => (
                      <RadioCard
                        key={choice.value}
                        value={choice.value}
                        title={choice.title}
                        description={choice.description}
                        trailing={choice.trailing}
                        icon={ICONS[choice.value]}
                      />
                    ))}
                  </RadioGroup>
                </DialogBody>
              </>
            ) :
            (
              <>
                <DialogHeader>
                  <DialogTitle>Review</DialogTitle>
                  <DialogDescription>Go back to change anything.</DialogDescription>
                </DialogHeader>
                <DialogBody>
                  <dl className="overflow-hidden rounded-lg shadow-hairline">
                    {STEPS.map((item) => (
                      <div
                        key={item.key}
                        className="flex h-14 items-center justify-between px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
                      >
                        <dt className="text-fg-muted capitalize">{item.key}</dt>
                        <dd className="font-medium">{answers[item.key]}</dd>
                      </div>
                    ))}
                  </dl>
                </DialogBody>
              </>
            )}
        </MorphSwap>
        <DialogFooter>
          {review ?
            (
              <DialogClose variant="primary" action={create}>
                Create workspace
              </DialogClose>
            ) :
            (
              <Button size="lg" block onClick={forward}>
                Continue
              </Button>
            )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
