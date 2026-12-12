import { type MouseEvent, useCallback, useState } from "react"

import { Avatar, AvatarGroup } from "@envoyos/tide-ui/avatar"
import { Badge } from "@envoyos/tide-ui/badge"
import { Button } from "@envoyos/tide-ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  cardVariants,
  NameCard
} from "@envoyos/tide-ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/tide-ui/dropdown-menu"
import { Progress } from "@envoyos/tide-ui/progress"
import { toast } from "@envoyos/tide-ui/toast"
import {
  ChevronRightIcon,
  CircleCheckIcon,
  ClockIcon,
  CreditCardIcon,
  EllipsisIcon,
  FolderIcon,
  HardDriveIcon,
  SparklesIcon
} from "lucide-react"

import { Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import { ICONS } from "../../docs/overlays-icons.tsx"
import { avatar, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Card",
  group: "Display",
  order: 1,
  lead: "A surface that groups related content.",
  uses: ["motion"]
}

const NORTHWIND = { name: "Northwind", color: "#7c3aed", members: 1947 }
const ACME = { name: "Acme Inc.", color: "#0b5db3", members: 4812 }
const FABRIKAM = { name: "Fabrikam", color: "#0b7a52", members: 312 }

const LIVE = (
  <Badge tone="glass" size="sm" dot="pulse">
    Active
  </Badge>
)

const PAUSED = (
  <Badge tone="glass" size="sm" dot>
    Paused
  </Badge>
)

function Replay() {
  const [run, setRun] = useState(0)
  const replay = useCallback(() => setRun((value) => value + 1), [])
  return (
    <div className="flex w-full max-w-[320px] flex-col items-center gap-5">
      <NameCard
        key={run}
        name={NORTHWIND.name}
        color={NORTHWIND.color}
        status={LIVE}
        count={NORTHWIND.members}
        countLabel="members"
        reveal
        className="w-full"
      />
      <Button variant="secondary" onClick={replay}>
        Replay
      </Button>
    </div>
  )
}

const VARIANTS = ["elevated", "outline", "flat", "field"] as const

const openWorkspace = (event: MouseEvent<HTMLAnchorElement>) => {
  event.preventDefault()
  toast("Opened Northwind", { description: event.currentTarget.dataset["variant"] })
}

const upgrade = () =>
  new Promise<void>((resolve) => {
    window.setTimeout(resolve, 1200)
  })

function UpgradeCard() {
  const [pro, setPro] = useState(false)
  const buy = useCallback(async () => {
    await upgrade()
    setPro(true)
    toast.success("Welcome to Pro", { description: "Your card ending 4242 was charged $12" })
  }, [])
  const downgrade = useCallback(() => {
    setPro(false)
    toast("Back on the Free plan")
  }, [])
  return (
    <Card className="w-full max-w-[360px]">
      <CardHeader>
        <span className="flex items-center justify-between gap-3">
          <CardTitle>{pro ? "You're on Pro" : "Upgrade to Pro"}</CardTitle>
          {pro ?
            (
              <Badge tone="live" dot>
                Active
              </Badge>
            ) :
            (
              <Badge tone="accent">
                <SparklesIcon aria-hidden="true" />
                Popular
              </Badge>
            )}
        </span>
        <CardDescription>Unlimited projects and priority support</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex h-12 items-center justify-between rounded-md bg-field px-4 text-[15px]">
          <span className="flex items-center gap-2 font-medium">
            <CreditCardIcon aria-hidden="true" className="size-4 text-icon" />
            Billing
          </span>
          <span className="text-fg-muted">{pro ? "Renews Jan 11" : "$12 per month"}</span>
        </div>
      </CardContent>
      <CardFooter>
        {pro ?
          (
            <Button block variant="secondary" onClick={downgrade}>
              Cancel plan
            </Button>
          ) :
          (
            <Button block onClick={buy}>
              Upgrade now
            </Button>
          )}
      </CardFooter>
    </Card>
  )
}

const MEMBERS = TEAM.slice(0, 6)
const WEBSITE_MARK = <Avatar name="Website" shape="square" color="#7c3aed" />
const RENAME = <FolderIcon aria-hidden="true" />

function ProjectCard() {
  const [archived, setArchived] = useState(false)
  const [done, setDone] = useState(34)
  const rename = useCallback(() => toast("Rename is a demo", { description: "Website keeps its name" }), [])
  const duplicate = useCallback(() => toast.success("Duplicated as Website copy"), [])
  const toggleArchive = useCallback(() => {
    setArchived(!archived)
    toast(archived ? "Website restored" : "Website archived")
  }, [archived])
  const complete = useCallback(() => setDone((value) => Math.min(value + 1, 48)), [])
  return (
    <Card className="w-full max-w-[380px]">
      <CardHeader className="flex-row items-start gap-3">
        {WEBSITE_MARK}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <CardTitle>Website</CardTitle>
          <CardDescription>Marketing site and docs</CardDescription>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger variant="ghost" size="icon" aria-label="Website actions" className="-mt-1 -mr-2">
            <EllipsisIcon aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem icon={RENAME} onSelect={rename}>
              Rename
            </DropdownMenuItem>
            <DropdownMenuItem icon={ICONS.copy} onSelect={duplicate}>
              Duplicate
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem icon={ICONS.archive} onSelect={toggleArchive}>
              {archived ? "Restore" : "Archive"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Progress value={done} max={48} label={`${done} of 48 tasks`} showValue />
        <div className="flex items-center justify-between gap-3">
          <AvatarGroup max={4} size="sm">
            {MEMBERS.map((member) => (
              <Avatar key={member.username} name={member.name} src={avatar(member.username)} size="sm" />
            ))}
          </AvatarGroup>
          {archived ?
            <Badge tone="neutral">Archived</Badge> :
            (
              <span className="flex items-center gap-1.5 text-sm text-fg-muted">
                <ClockIcon aria-hidden="true" className="size-4 text-icon" />
                Due Dec 20
              </span>
            )}
        </div>
      </CardContent>
      <CardFooter className="border-t border-hairline pt-4">
        <Button variant="secondary" block onClick={complete} disabled={archived || done === 48}>
          <CircleCheckIcon aria-hidden="true" />
          Complete a task
        </Button>
      </CardFooter>
    </Card>
  )
}

const PROPS = [
  {
    name: "variant",
    type: "\"elevated\" | \"outline\" | \"flat\" | \"field\"",
    default: "\"elevated\"",
    description: "Card: surface and edge."
  },
  {
    name: "interactive",
    type: "boolean",
    default: "false",
    description: "Card: a shadow lift on hover and a focus ring."
  },
  { name: "name", type: "string", description: "NameCard: the title shown large." },
  {
    name: "color",
    type: "string",
    default: "accent-solid",
    description: "NameCard: background colour."
  },
  {
    name: "status",
    type: "ReactNode",
    description: "NameCard: top-right chip, usually a glass Badge."
  },
  { name: "count", type: "number", description: "NameCard: a count, bottom right." },
  { name: "countLabel", type: "string", default: "\"members\"", description: "NameCard: the word after the count." },
  {
    name: "reveal",
    type: "boolean",
    default: "false",
    description: "NameCard: flips up with a shine, once."
  }
] as const

export default function CardPage() {
  return (
    <>
      <Section title="Surfaces">
        <Preview
          height="lg"
          code={`<Card>\n  <CardHeader>\n    <CardTitle>Storage</CardTitle>\n    <CardDescription>Used across all projects.</CardDescription>\n  </CardHeader>\n</Card>`}
        >
          <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
            {VARIANTS.map((variant) => (
              <Specimen key={variant} label={variant} className="w-full *:first:w-full">
                <Card variant={variant} className="w-full">
                  <CardHeader className="pb-5">
                    <span className="flex items-center gap-2">
                      <HardDriveIcon aria-hidden="true" className="size-4 text-icon" />
                      <CardTitle>Storage</CardTitle>
                    </span>
                    <CardDescription>42 GB of 100 GB used</CardDescription>
                  </CardHeader>
                </Card>
              </Specimen>
            ))}
          </div>
        </Preview>
      </Section>

      <Section
        title="Interactive"
        lead="Use cardVariants on a real link or button."
      >
        <Preview
          code={`<a href="/workspaces/northwind" className={cardVariants({ variant: "elevated", interactive: true })}>…</a>`}
        >
          <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
            {VARIANTS.map((variant) => (
              <a
                key={variant}
                href="#interactive"
                data-variant={`${variant} card`}
                onClick={openWorkspace}
                aria-label={`Northwind, ${variant} card`}
                className={cardVariants({ variant, interactive: true, className: "no-underline" })}
              >
                <CardHeader className="pb-5">
                  <span className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2">
                      <FolderIcon aria-hidden="true" className="size-4 shrink-0 text-icon" />
                      <CardTitle>Northwind</CardTitle>
                    </span>
                    <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-icon" />
                  </span>
                  <CardDescription>{variant}, 1,947 members</CardDescription>
                </CardHeader>
              </a>
            ))}
          </div>
        </Preview>
      </Section>

      <Section title="With actions">
        <Preview code={`<Card>…<CardFooter><Button block onClick={upgrade}>Upgrade now</Button></CardFooter></Card>`}>
          <UpgradeCard />
        </Preview>
      </Section>

      <Section title="Project">
        <Preview
          height="lg"
          code={`<Card>\n  <CardHeader className="flex-row">…<DropdownMenu>…</DropdownMenu></CardHeader>\n  <CardContent><Progress value={34} max={48} label="34 of 48 tasks" showValue /></CardContent>\n  <CardFooter><Button variant="secondary" block>Complete a task</Button></CardFooter>\n</Card>`}
        >
          <ProjectCard />
        </Preview>
      </Section>

      <Section title="Name card">
        <Preview
          height="lg"
          code={`<NameCard name="Acme Inc." color="#0b5db3" status={<Badge tone="glass" dot="pulse">Active</Badge>} count={4812} countLabel="members" />`}
        >
          <NameCard
            name={ACME.name}
            color={ACME.color}
            status={LIVE}
            count={ACME.members}
            countLabel="members"
            className="w-[300px]"
          />
          <NameCard
            name={FABRIKAM.name}
            color={FABRIKAM.color}
            status={PAUSED}
            count={FABRIKAM.members}
            countLabel="members"
            className="w-[300px]"
          />
          <NameCard
            name="A workspace with a very long name"
            color={NORTHWIND.color}
            count={0}
            countLabel="members"
            className="w-[300px]"
          />
        </Preview>
      </Section>

      <Section
        title="Reveal"
        lead="For a moment worth marking, like creating a workspace."
      >
        <Preview height="xl" code={`<NameCard name="Northwind" reveal />`}>
          <Replay />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
