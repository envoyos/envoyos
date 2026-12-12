import { useCallback, useState } from "react"

import { Avatar } from "@envoyos/tide-ui/avatar"
import { buttonVariants } from "@envoyos/tide-ui/button"
import { toast } from "@envoyos/tide-ui/toast"
import { Tooltip, TooltipContent, TooltipTrigger } from "@envoyos/tide-ui/tooltip"
import { CheckIcon, CopyIcon, ExternalLinkIcon, PauseIcon, PlayIcon, PlusIcon, SearchIcon } from "lucide-react"
import { TextMorph } from "torph/react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Tooltip",
  group: "Overlays",
  order: 5,
  lead: "A short label shown on hover or focus.",
  uses: ["@ui-sdk/react/tooltip", "torph"]
}

const ICON_BUTTON = buttonVariants({ variant: "soft", size: "icon" })

const STACK = TEAM.slice(0, 4)

const SIDES = ["top", "right", "bottom", "left"] as const

const GHOST_ICON = buttonVariants({ variant: "ghost", size: "icon" })

const newProject = () => toast.success("Created Untitled project")
const openTab = () => toast("Opened Website in a new tab")
const search = () => toast("Opened search")
const acknowledge = () => toast("Got it")

function PauseSync() {
  const [paused, setPaused] = useState(false)
  const toggle = useCallback(() => {
    setPaused(!paused)
    toast(paused ? "Sync resumed" : "Sync paused")
  }, [paused])
  return (
    <Tooltip closeOnPress={false}>
      <TooltipTrigger className={GHOST_ICON} aria-label={paused ? "Resume sync" : "Pause sync"} onClick={toggle}>
        {paused ? <PlayIcon aria-hidden="true" /> : <PauseIcon aria-hidden="true" />}
      </TooltipTrigger>
      <TooltipContent>
        <TextMorph>{paused ? "Resume sync" : "Pause sync"}</TextMorph>
      </TooltipContent>
    </Tooltip>
  )
}

function CopyWithFeedback() {
  const [copied, setCopied] = useState(false)
  const copy = useCallback(async () => {
    await navigator.clipboard.writeText("https://app.example.com/p/website")
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }, [])
  return (
    <Tooltip closeOnPress={false}>
      <TooltipTrigger className={ICON_BUTTON} onClick={copy} aria-label="Copy link">
        {copied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
      </TooltipTrigger>
      <TooltipContent>
        <TextMorph>{copied ? "Copied" : "Copy link"}</TextMorph>
      </TooltipContent>
    </Tooltip>
  )
}

const PROPS = [
  {
    name: "delay",
    type: "number",
    default: "450",
    description: "Milliseconds the pointer rests before it opens."
  },
  {
    name: "closeDelay",
    type: "number",
    default: "80",
    description: "Grace period after the pointer leaves."
  },
  {
    name: "shortcut",
    type: "string",
    description: "A key hint like \"mod+k\"."
  },
  {
    name: "closeOnPress",
    type: "boolean",
    default: "true",
    description: "False keeps it open so the text can change, like Copied."
  },
  {
    name: "toggleable",
    type: "boolean",
    default: "false",
    description: "Press to show on touch screens, for info buttons."
  },
  {
    name: "side",
    type: "Side",
    default: "\"top\"",
    description: "On TooltipContent: preferred side."
  },
  {
    name: "arrow / showShortcut",
    type: "boolean",
    default: "false",
    description: "On TooltipContent."
  }
] as const

export default function TooltipPage() {
  return (
    <>
      <Section title="Basic">
        <Preview
          code={`<Tooltip>
  <TooltipTrigger aria-label="New project"><PlusIcon /></TooltipTrigger>
  <TooltipContent>New project</TooltipContent>
</Tooltip>`}
        >
          <div className="flex gap-2 rounded-xl bg-bg p-1.5 shadow-card">
            <Tooltip>
              <TooltipTrigger className={GHOST_ICON} aria-label="New project" onClick={newProject}>
                <PlusIcon aria-hidden="true" />
              </TooltipTrigger>
              <TooltipContent>New project</TooltipContent>
            </Tooltip>
            <PauseSync />
            <Tooltip>
              <TooltipTrigger className={GHOST_ICON} aria-label="Open in a new tab" onClick={openTab}>
                <ExternalLinkIcon aria-hidden="true" />
              </TooltipTrigger>
              <TooltipContent>Open in a new tab</TooltipContent>
            </Tooltip>
          </div>
        </Preview>
      </Section>

      <Section title="With a shortcut">
        <Preview
          code={`<Tooltip shortcut="mod+k">\n  …\n  <TooltipContent showShortcut>Search</TooltipContent>\n</Tooltip>`}
        >
          <Tooltip shortcut="mod+k">
            <TooltipTrigger className={ICON_BUTTON} aria-label="Search" onClick={search}>
              <SearchIcon aria-hidden="true" />
            </TooltipTrigger>
            <TooltipContent showShortcut>Search</TooltipContent>
          </Tooltip>
        </Preview>
      </Section>

      <Section title="Sides and arrow">
        <Preview code={`<TooltipContent side="right" arrow>Right</TooltipContent>`}>
          {SIDES.map((side) => (
            <Tooltip key={side}>
              <TooltipTrigger className={buttonVariants({ variant: "outline" })}>
                {side}
              </TooltipTrigger>
              <TooltipContent side={side} arrow>
                Opens {side}
              </TooltipContent>
            </Tooltip>
          ))}
        </Preview>
      </Section>

      <Section title="On avatars">
        <Preview
          code={`<Tooltip>\n  <TooltipTrigger aria-label="shadcn"><Avatar name="shadcn" src={avatar("shadcn")} /></TooltipTrigger>\n  <TooltipContent>shadcn</TooltipContent>\n</Tooltip>`}
        >
          <div className="flex -space-x-2">
            {STACK.map((member) => (
              <Tooltip key={member.username}>
                <TooltipTrigger
                  className="rounded-full ring-2 ring-bg focus-ring"
                  aria-label={member.name}
                >
                  <Avatar name={member.name} src={avatar(member.username)} />
                </TooltipTrigger>
                <TooltipContent>{member.name}</TooltipContent>
              </Tooltip>
            ))}
          </div>
        </Preview>
      </Section>

      <Section title="Long text">
        <Preview code={`<TooltipContent>…a longer explanation…</TooltipContent>`}>
          <Tooltip>
            <TooltipTrigger className={buttonVariants({ variant: "secondary" })}>
              Why archived?
            </TooltipTrigger>
            <TooltipContent arrow>
              Projects archive after 90 days without activity. Restore one any time from settings.
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger className={buttonVariants({ variant: "secondary" })} onClick={acknowledge}>
              OK
            </TooltipTrigger>
            <TooltipContent>OK</TooltipContent>
          </Tooltip>
        </Preview>
      </Section>

      <Section title="Feedback in place">
        <Preview
          code={`<Tooltip closeOnPress={false}>\n  …\n  <TooltipContent><TextMorph>{copied ? "Copied" : "Copy link"}</TextMorph></TooltipContent>\n</Tooltip>`}
        >
          <CopyWithFeedback />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
