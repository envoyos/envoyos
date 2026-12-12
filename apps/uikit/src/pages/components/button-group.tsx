import { Effect } from "effect"
import { type ReactNode, useCallback, useState } from "react"

import { Button } from "@envoyos/ui/button"
import { ButtonGroup, ButtonGroupSeparator, ButtonGroupText } from "@envoyos/ui/button-group"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CombineIcon,
  CopyIcon,
  ExternalLinkIcon,
  EyeIcon,
  GitCommitVerticalIcon,
  GitMergeIcon,
  MinusIcon,
  PencilIcon,
  PlusIcon,
  RocketIcon,
  RotateCcwIcon,
  UndoIcon,
  ZoomInIcon,
  ZoomOutIcon
} from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

import { copyText } from "../../docs/clipboard.ts"
import { Note, Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Button group",
  group: "Actions",
  order: 2,
  lead: "Buttons joined into one control."
}

const MERGE_METHODS = {
  merge: {
    label: "Merge",
    Icon: GitMergeIcon,
    description: "Keeps every commit",
    done: "Merged 4 commits into main"
  },
  squash: {
    label: "Squash and merge",
    Icon: CombineIcon,
    description: "One commit on main",
    done: "Squashed 4 commits into one on main"
  },
  rebase: {
    label: "Rebase and merge",
    Icon: GitCommitVerticalIcon,
    description: "Linear history",
    done: "Rebased 4 commits onto main"
  }
} as const

type MergeMethod = keyof typeof MERGE_METHODS

const isMergeMethod = (value: string): value is MergeMethod => value in MERGE_METHODS

const MERGE_ORDER = ["merge", "squash", "rebase"] as const

// Built once, so each menu row gets a stable element rather than a new one every render.
const MERGE_ICONS: Readonly<Record<MergeMethod, ReactNode>> = {
  merge: <GitMergeIcon aria-hidden="true" />,
  squash: <CombineIcon aria-hidden="true" />,
  rebase: <GitCommitVerticalIcon aria-hidden="true" />
}

const SEAT_PRICE = 12
const MIN_SEATS = 1
const MAX_SEATS = 20
const ZOOM_STEPS = [50, 75, 100, 125, 150, 200] as const

const WEEK_START = new Date(2026, 11, 7)
const DAY_MS = 86_400_000
const SHORT_DATE = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" })

const EYE = <EyeIcon aria-hidden="true" />
const ROCKET = <RocketIcon aria-hidden="true" />
const UNDO = <UndoIcon aria-hidden="true" />

const slowly = () => Effect.runPromise(Effect.sleep(1200))

const copyPath = async () => {
  await copyText("src/components/header.tsx", () => toast.success("Copied the file path"))
}
const editFile = () => toast("Opened header.tsx in the editor")
const openFile = () => toast("Opened header.tsx in a new tab")

const archive = () => toast("Archived 3 conversations")
const report = () => toast.warning("Reported 3 conversations as spam")
const snooze = () => toast("Snoozed 3 conversations until tomorrow")

const discard = () => toast("Discarded your changes")
const save = async () => {
  await slowly()
  toast.success("Settings saved")
}

const PROPS = [
  {
    name: "orientation",
    type: "\"horizontal\" | \"vertical\"",
    default: "\"horizontal\"",
    description: "Which way the buttons join."
  },
  {
    name: "attached",
    type: "boolean",
    default: "true",
    description: "Join the buttons, or space them 8px apart."
  },
  {
    name: "ButtonGroupSeparator",
    type: "component",
    description: "A divider for buttons that share a fill."
  },
  {
    name: "ButtonGroupText",
    type: "component",
    description: "A static cell, like a unit or a value."
  }
] as const

function MergeButton() {
  const [method, setMethod] = useState<MergeMethod>("squash")
  const choose = useCallback((value: string | null) => {
    if (value !== null && isMergeMethod(value)) {
      setMethod(value)
    }
  }, [])
  const merge = useCallback(async () => {
    await slowly()
    toast.success("Pull request #482 merged", { description: MERGE_METHODS[method].done })
  }, [method])

  const { Icon, label } = MERGE_METHODS[method]
  return (
    <ButtonGroup aria-label="Merge pull request">
      <Button onClick={merge} pendingAnnouncement="Merging">
        <Icon aria-hidden="true" />
        {label}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger variant="primary" size="icon" aria-label="Choose how to merge">
          <ChevronDownIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[264px]">
          <DropdownMenuRadioGroup value={method} onValueChange={choose}>
            <DropdownMenuLabel>Merge method</DropdownMenuLabel>
            {MERGE_ORDER.map((value) => (
              <DropdownMenuRadioItem
                key={value}
                value={value}
                label={MERGE_METHODS[value].label}
                icon={MERGE_ICONS[value]}
                closeOnSelect
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  {MERGE_METHODS[value].label}
                  <span className="text-[13px] font-normal text-fg-muted">{MERGE_METHODS[value].description}</span>
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </ButtonGroup>
  )
}

function DeployButton() {
  const deploy = useCallback(async () => {
    await slowly()
    toast.success("Deployed to production", { description: "main at 4f2a9c1, live in 38s" })
  }, [])
  const run = useCallback((value: string) => {
    if (value === "preview") {
      toast("Preview deployment started", { description: "feat/header at 4f2a9c1" })
    }
    if (value === "promote") {
      toast.success("Promoted the preview to production")
    }
    if (value === "rollback") {
      toast.warning("Rolled back to the deployment from yesterday")
    }
  }, [])

  return (
    <ButtonGroup aria-label="Deploy">
      <Button variant="accent" onClick={deploy} pendingAnnouncement="Deploying">
        Deploy
      </Button>
      <DropdownMenu onAction={run}>
        <DropdownMenuTrigger variant="accent" size="icon" aria-label="More deploy options">
          <ChevronDownIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem value="preview" icon={EYE}>
            Deploy a preview
          </DropdownMenuItem>
          <DropdownMenuItem value="promote" icon={ROCKET}>
            Promote to production
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem value="rollback" icon={UNDO}>
            Roll back
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </ButtonGroup>
  )
}

function WeekPager() {
  const [offset, setOffset] = useState(0)
  const previous = useCallback(() => setOffset((value) => value - 1), [])
  const next = useCallback(() => setOffset((value) => value + 1), [])
  const today = useCallback(() => setOffset(0), [])
  const start = new Date(WEEK_START.getTime() + offset * 7 * DAY_MS)
  const end = new Date(start.getTime() + 6 * DAY_MS)

  return (
    <div className="flex flex-col items-center gap-2">
      <ButtonGroup aria-label="Week">
        <Button variant="secondary" size="icon" aria-label="Previous week" onClick={previous}>
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
        <ButtonGroupSeparator />
        <Button variant="secondary" onClick={today} disabled={offset === 0}>
          This week
        </Button>
        <ButtonGroupSeparator />
        <Button variant="secondary" size="icon" aria-label="Next week" onClick={next}>
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      </ButtonGroup>
      <span className="text-[13px] text-fg-muted tabular" aria-live="polite">
        {SHORT_DATE.format(start)} to {SHORT_DATE.format(end)}
      </span>
    </div>
  )
}

function SeatStepper() {
  const [seats, setSeats] = useState(3)
  const remove = useCallback(() => setSeats((value) => Math.max(MIN_SEATS, value - 1)), [])
  const add = useCallback(() => setSeats((value) => Math.min(MAX_SEATS, value + 1)), [])

  return (
    <div className="flex flex-col items-center gap-2">
      <ButtonGroup aria-label="Seats">
        <Button variant="soft" size="icon" aria-label="Remove a seat" onClick={remove} disabled={seats <= MIN_SEATS}>
          <MinusIcon aria-hidden="true" />
        </Button>
        <ButtonGroupText className="min-w-[88px] justify-center tabular" aria-live="polite">
          {seats} {seats === 1 ? "seat" : "seats"}
        </ButtonGroupText>
        <Button variant="soft" size="icon" aria-label="Add a seat" onClick={add} disabled={seats >= MAX_SEATS}>
          <PlusIcon aria-hidden="true" />
        </Button>
      </ButtonGroup>
      <span className="text-[13px] text-fg-muted tabular">
        ${seats * SEAT_PRICE} a month, ${SEAT_PRICE} per seat
      </span>
    </div>
  )
}

function ZoomControls() {
  const [step, setStep] = useState(2)
  const zoomIn = useCallback(() => setStep((value) => Math.min(ZOOM_STEPS.length - 1, value + 1)), [])
  const zoomOut = useCallback(() => setStep((value) => Math.max(0, value - 1)), [])
  const reset = useCallback(() => setStep(2), [])

  return (
    <div className="flex items-center gap-3">
      <ButtonGroup orientation="vertical" aria-label="Zoom">
        <Button
          variant="outline"
          size="icon"
          aria-label="Zoom in"
          onClick={zoomIn}
          disabled={step === ZOOM_STEPS.length - 1}
        >
          <ZoomInIcon aria-hidden="true" />
        </Button>
        <Button variant="outline" size="icon" aria-label="Reset zoom" onClick={reset} disabled={step === 2}>
          <RotateCcwIcon aria-hidden="true" />
        </Button>
        <Button variant="outline" size="icon" aria-label="Zoom out" onClick={zoomOut} disabled={step === 0}>
          <ZoomOutIcon aria-hidden="true" />
        </Button>
      </ButtonGroup>
      <span className="w-12 text-sm font-medium tabular" aria-live="polite">{ZOOM_STEPS[step]}%</span>
    </div>
  )
}

export default function ButtonGroupPage() {
  return (
    <>
      <Section title="Basic">
        <Preview
          code={`<ButtonGroup aria-label="File">
  <Button variant="secondary" onClick={copyPath}><CopyIcon /> Copy path</Button>
  <ButtonGroupSeparator />
  <Button variant="secondary" onClick={edit}><PencilIcon /> Edit</Button>
  <ButtonGroupSeparator />
  <Button variant="secondary" onClick={open}><ExternalLinkIcon /> Open</Button>
</ButtonGroup>`}
        >
          <ButtonGroup aria-label="File">
            <Button variant="secondary" onClick={copyPath}>
              <CopyIcon aria-hidden="true" />
              Copy path
            </Button>
            <ButtonGroupSeparator />
            <Button variant="secondary" onClick={editFile}>
              <PencilIcon aria-hidden="true" />
              Edit
            </Button>
            <ButtonGroupSeparator />
            <Button variant="secondary" onClick={openFile}>
              <ExternalLinkIcon aria-hidden="true" />
              Open
            </Button>
          </ButtonGroup>
        </Preview>
      </Section>

      <Section title="Split button">
        <Preview
          code={`<ButtonGroup aria-label="Merge pull request">
  <Button onClick={merge}><Icon /> {label}</Button>
  <DropdownMenu>
    <DropdownMenuTrigger variant="primary" size="icon" aria-label="Choose how to merge">
      <ChevronDownIcon />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuRadioGroup value={method} onValueChange={setMethod}>
        <DropdownMenuRadioItem value="merge" icon={<GitMergeIcon />} closeOnSelect>
          Merge
          <span>Keeps every commit</span>
        </DropdownMenuRadioItem>
        …
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
</ButtonGroup>`}
        >
          <MergeButton />
        </Preview>
      </Section>

      <Section title="Joined fills">
        <Preview>
          <ButtonGroup aria-label="Conversation actions">
            <Button onClick={archive}>Archive</Button>
            <Button onClick={report}>Report</Button>
            <Button onClick={snooze}>Snooze</Button>
          </ButtonGroup>
          <WeekPager />
          <DeployButton />
          <ButtonGroup aria-label="Clipboard">
            <Button variant="secondary" onClick={copyPath}>
              Copy
            </Button>
            <ButtonGroupSeparator />
            <Button variant="secondary" disabled>
              Paste
            </Button>
          </ButtonGroup>
        </Preview>
      </Section>

      <Section title="Stepper">
        <Preview
          code={`const [seats, setSeats] = useState(3)

<ButtonGroup aria-label="Seats">
  <Button variant="soft" size="icon" aria-label="Remove a seat" onClick={remove} disabled={seats <= 1}>
    <MinusIcon />
  </Button>
  <ButtonGroupText>{seats} seats</ButtonGroupText>
  <Button variant="soft" size="icon" aria-label="Add a seat" onClick={add}><PlusIcon /></Button>
</ButtonGroup>`}
        >
          <SeatStepper />
        </Preview>
      </Section>

      <Section title="Orientation">
        <Preview height="lg">
          <Specimen label="vertical">
            <ZoomControls />
          </Specimen>
          <Specimen label="spaced">
            <ButtonGroup attached={false} aria-label="Confirm">
              <Button variant="ghost" onClick={discard}>
                Cancel
              </Button>
              <Button onClick={save} pendingAnnouncement="Saving">
                Save
              </Button>
            </ButtonGroup>
          </Specimen>
        </Preview>
      </Section>

      <Section title="Guidance">
        <Note tone="dont">
          Don't join buttons of different variants, except a split button. The shape stops reading as one.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
