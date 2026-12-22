/**
 * Dialog example: a multi-step setup where each step is a choice and the last step reads them back.
 * @stability unstable
 * @since 0.0.1
 */
import { type ReactNode, useState } from "react"

import { Button } from "@envoyos/ui/button"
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
} from "@envoyos/ui/dialog"
import { BuildingIcon, ChevronLeftIcon, FactoryIcon, StoreIcon } from "@envoyos/ui/icons"
import { MorphSwap } from "@envoyos/ui/morph"
import { RadioCard, RadioGroup } from "@envoyos/ui/radio-group"
import { toast } from "@envoyos/ui/toast"

type Key = "workspace" | "plan" | "billing"

interface Choice {
  readonly value: string
  readonly title: string
  readonly description: string
  readonly trailing?: string
}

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

/**
 * A multi-step setup where each step is a choice and the last step reads them back.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Steps() {
  const [step, setStep] = useState(0)
  const [direction, setDirection] = useState(1)
  const [answers, setAnswers] = useState(FIRST)

  const current = STEPS[step]

  const back = () => {
    setDirection(-1)
    setStep(Math.max(0, step - 1))
  }

  const forward = () => {
    setDirection(1)
    setStep(Math.min(STEPS.length, step + 1))
  }

  // Reset once the close animation ends, so the content doesn't jump back while it fades out.
  const reset = (open: boolean) => {
    if (open) return

    setStep(0)
    setAnswers(FIRST)
  }

  const choose = (value: unknown) => {
    if (current === undefined || typeof value !== "string") return

    setAnswers({ ...answers, [current.key]: value })
  }

  const create = () => {
    toast.success("Workspace ready", {
      description: `${answers.workspace} on ${answers.plan}, billed ${answers.billing.toLowerCase()}`
    })
  }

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
          {current ?
            (
              <Button size="lg" block onClick={forward}>
                Continue
              </Button>
            ) :
            (
              <DialogClose variant="primary" action={create}>
                Create workspace
              </DialogClose>
            )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
