import { Effect } from "effect"
import { type ReactNode, useCallback, useState } from "react"

import { Button } from "@envoyos/ui/button"
import { Card } from "@envoyos/ui/card"
import {
  ArrowRightIcon,
  CopyIcon,
  MoreHorizontalIcon,
  PlusIcon,
  SendIcon,
  SettingsIcon,
  Trash2Icon
} from "@envoyos/ui/icons"
import { Tooltip, TooltipContent, TooltipTrigger } from "@envoyos/ui/tooltip"

import { copyText } from "../../docs/clipboard.ts"
import { ConfirmDialog } from "../../docs/confirm-dialog.tsx"
import { Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Button",
  group: "Actions",
  order: 1,
  lead: "Triggers an action. Async handlers show a pending state.",
  uses: ["@ui-sdk/react/button", "web-haptics"]
}

/** Stays focusable and hoverable so its tooltip can say why it is disabled. */
const DISABLED_TRIGGER = <Button disabled focusableWhenDisabled />

const wait = () => Effect.runPromise(Effect.sleep(1800))

const deploy = wait
const saveChanges = wait

const share = () => copyText("https://app.example.com/p/website")
const copyId = () => copyText("prj_1")

const SIZES = ["xs", "sm", "md", "lg", "xl"] as const
const ICON_SIZES = ["icon-xs", "icon-sm", "icon", "icon-lg"] as const
const VARIANTS = [
  "primary",
  "secondary",
  "soft",
  "outline",
  "ghost",
  "accent",
  "danger",
  "danger-soft",
  "link"
] as const

const PROPS = [
  {
    name: "variant",
    type:
      "\"primary\" | \"secondary\" | \"soft\" | \"outline\" | \"ghost\" | \"accent\" | \"danger\" | \"danger-soft\" | \"link\"",
    default: "\"primary\"",
    description: "Visual weight."
  },
  {
    name: "size",
    type: "\"xs\" | \"sm\" | \"md\" | \"lg\" | \"xl\" | \"icon-xs\" | \"icon-sm\" | \"icon\" | \"icon-lg\"",
    default: "\"md\"",
    description: "Height and padding."
  },
  {
    name: "shape",
    type: "\"rounded\" | \"pill\"",
    default: "\"pill\"",
    description: "Use rounded corners for rectangular controls."
  },
  { name: "block", type: "boolean", default: "false", description: "Fill the container width." },
  {
    name: "loading",
    type: "boolean",
    default: "false",
    description: "Show the spinner for state you track yourself."
  },
  {
    name: "haptic",
    type: "HapticKind | false",
    default: "\"light\"",
    description: "Tap feedback on supported phones."
  },
  {
    name: "onClick",
    type: "(event, details) => unknown",
    description: "Return a Promise to keep the button pending until it settles."
  },
  {
    name: "pendingAnnouncement",
    type: "string",
    default: "\"Loading\"",
    description: "What screen readers hear after a second of pending."
  }
] as const

function ConfirmButton({
  variant,
  size,
  label,
  children,
  title,
  description,
  confirmLabel
}: {
  readonly variant: "danger" | "danger-soft"
  readonly size?: "md" | "icon"
  readonly label?: string
  readonly children: ReactNode
  readonly title: string
  readonly description: string
  readonly confirmLabel: string
}) {
  const [open, setOpen] = useState(false)
  const ask = useCallback(() => setOpen(true), [])
  const close = useCallback(() => setOpen(false), [])
  return (
    <>
      <Button variant={variant} size={size ?? "md"} aria-label={label} onClick={ask}>
        {children}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
        confirmLabel={confirmLabel}
        onConfirm={close}
      />
    </>
  )
}

export default function ButtonPage() {
  return (
    <>
      <Section title="Variants">
        <Preview
          code={`<Button>Continue</Button>
<Button variant="secondary">Add member</Button>
<Button variant="outline">Share</Button>
<Button variant="accent">Upgrade</Button>
<Button variant="danger-soft">Clear history</Button>`}
        >
          <Specimen label="primary">
            <Button>Continue</Button>
          </Specimen>
          <Specimen label="secondary">
            <Button variant="secondary">
              Add member
            </Button>
          </Specimen>
          <Specimen label="soft">
            <Button variant="soft">
              Edit
            </Button>
          </Specimen>
          <Specimen label="outline">
            <Button variant="outline" onClick={share}>
              Share
            </Button>
          </Specimen>
          <Specimen label="ghost">
            <Button variant="ghost">
              Cancel
            </Button>
          </Specimen>
          <Specimen label="accent">
            <Button variant="accent">
              Upgrade
            </Button>
          </Specimen>
          <Specimen label="danger">
            <ConfirmButton
              variant="danger"
              title="Delete the Website project?"
              description="The project, its 24 tasks and its files are gone for good."
              confirmLabel="Delete"
            >
              Delete
            </ConfirmButton>
          </Specimen>
          <Specimen label="danger-soft">
            <ConfirmButton
              variant="danger-soft"
              title="Clear your history?"
              description="Recent searches and opened files are forgotten on every device."
              confirmLabel="Clear history"
            >
              Clear history
            </ConfirmButton>
          </Specimen>
          <Specimen label="link">
            <Button variant="link">
              View changelog
            </Button>
          </Specimen>
        </Preview>
      </Section>

      <Section title="On a card">
        <Preview className="p-4 sm:p-6">
          <Card className="w-full flex-row flex-wrap items-center justify-center gap-3 p-5">
            {VARIANTS.map((variant) => (
              <Button key={variant} variant={variant}>
                {variant}
              </Button>
            ))}
          </Card>
        </Preview>
      </Section>

      <Section title="Sizes">
        <Preview
          code={`<Button size="xs">Deploy</Button>\n<Button size="lg">Deploy</Button>\n<Button size="xl" shape="rounded">Deploy</Button>`}
        >
          {SIZES.map((size) => (
            <Specimen key={size} label={size}>
              <Button size={size} onClick={deploy} pendingAnnouncement="Deploying">
                Deploy
              </Button>
            </Specimen>
          ))}
          <Specimen label="xl, rounded">
            <Button size="xl" shape="rounded">
              Get started
            </Button>
          </Specimen>
        </Preview>
      </Section>

      <Section title="With icons">
        <Preview
          code={`<Button><PlusIcon /> New project</Button>\n<Button size="icon" variant="soft" aria-label="Send"><SendIcon /></Button>`}
        >
          <Button variant="secondary">
            <PlusIcon aria-hidden="true" />
            New project
          </Button>
          <Button>
            Continue
            <ArrowRightIcon aria-hidden="true" />
          </Button>
          <Button size="icon" variant="soft" aria-label="Send">
            <SendIcon aria-hidden="true" />
          </Button>
          <ConfirmButton
            variant="danger-soft"
            size="icon"
            label="Delete"
            title="Delete this task?"
            description="Its comments and attachments are deleted with it."
            confirmLabel="Delete task"
          >
            <Trash2Icon aria-hidden="true" />
          </ConfirmButton>
        </Preview>
      </Section>

      <Section
        title="Icon buttons"
        lead="Name each with aria-label."
      >
        <Preview
          code={`<Button size="icon-sm" variant="ghost" aria-label="Settings"><SettingsIcon /></Button>`}
        >
          {ICON_SIZES.map((size) => (
            <Specimen key={size} label={size}>
              <Button size={size} variant="secondary" aria-label="Copy project id" onClick={copyId}>
                <CopyIcon aria-hidden="true" />
              </Button>
            </Specimen>
          ))}
          <Specimen label="ghost">
            <Button size="icon" variant="ghost" aria-label="Settings">
              <SettingsIcon aria-hidden="true" />
            </Button>
          </Specimen>
          <Specimen label="outline">
            <Button size="icon" variant="outline" aria-label="More">
              <MoreHorizontalIcon aria-hidden="true" />
            </Button>
          </Specimen>
          <Specimen label="rounded">
            <Button size="icon" shape="rounded" aria-label="Add a task">
              <PlusIcon aria-hidden="true" />
            </Button>
          </Specimen>
        </Preview>
      </Section>

      <Section
        title="Pending"
        lead="The width never changes while pending."
      >
        <Preview
          code={`<Button onClick={() => deploy()} pendingAnnouncement="Deploying">Deploy</Button>
<Button loading>Saving</Button>`}
        >
          <Button onClick={deploy} pendingAnnouncement="Deploying">
            Deploy
          </Button>
          <Button variant="secondary" onClick={saveChanges} pendingAnnouncement="Saving">
            Save changes
          </Button>
          <Button variant="outline" loading>
            Loading
          </Button>
          <Button variant="accent" loading>
            Upgrading
          </Button>
          <Button variant="danger" loading>
            Deleting
          </Button>
          <Button size="icon" variant="soft" loading aria-label="Sending">
            <SendIcon aria-hidden="true" />
          </Button>
        </Preview>
      </Section>

      <Section
        title="Disabled"
        lead="Keep it focusable when a tooltip explains why."
      >
        <Preview
          code={`<Tooltip>
  <TooltipTrigger render={<Button disabled focusableWhenDisabled />}>Deploy</TooltipTrigger>
  <TooltipContent>Add a title to deploy</TooltipContent>
</Tooltip>`}
        >
          {VARIANTS.map((variant) => (
            <Button key={variant} variant={variant} disabled>
              {variant}
            </Button>
          ))}
          <Tooltip>
            <TooltipTrigger render={DISABLED_TRIGGER}>
              Deploy
            </TooltipTrigger>
            <TooltipContent>Add a title to deploy</TooltipContent>
          </Tooltip>
        </Preview>
      </Section>

      <Section
        title="Long and short labels"
        lead="Labels never wrap. Wrap one in a truncate span to clip it."
      >
        <Preview
          code={`<Button block><span className="truncate">Invite a_very_long_name@example.com</span></Button>`}
        >
          <div className="flex w-full max-w-[280px] flex-col gap-3">
            <Button block>
              Continue with email
            </Button>
            <Button block variant="secondary">
              <PlusIcon aria-hidden="true" />
              <span className="truncate">Invite a_very_long_email_address_that_keeps_going@example.com</span>
            </Button>
            <div className="flex gap-2">
              <Button variant="outline">
                OK
              </Button>
              <Button variant="ghost">
                No
              </Button>
            </div>
          </div>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
