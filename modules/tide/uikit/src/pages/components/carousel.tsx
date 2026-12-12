import { useCallback, useState } from "react"

import { Avatar } from "@envoyos/tide-ui/avatar"
import { Badge } from "@envoyos/tide-ui/badge"
import { Button } from "@envoyos/tide-ui/button"
import { NameCard } from "@envoyos/tide-ui/card"
import {
  Carousel,
  CarouselContent,
  CarouselControls,
  CarouselDots,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  CarouselViewport
} from "@envoyos/tide-ui/carousel"
import { toast } from "@envoyos/tide-ui/toast"
import {
  ArrowRightIcon,
  BarChart3Icon,
  CalendarIcon,
  FileTextIcon,
  FolderKanbanIcon,
  MessagesSquareIcon,
  QuoteIcon,
  ReceiptIcon
} from "lucide-react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Carousel",
  group: "Display",
  order: 10,
  lead: "Slides you swipe or page through.",
  uses: ["@ui-sdk/react/carousel"]
}

const LIVE = (
  <Badge tone="glass" size="sm" dot="pulse">
    Active
  </Badge>
)

const WORKSPACES = [
  { id: "northwind", name: "Northwind", color: "#7c3aed", members: 1947 },
  { id: "acme", name: "Acme Inc.", color: "#0b5db3", members: 4812 },
  { id: "fabrikam", name: "Fabrikam", color: "#0b7a52", members: 312 }
] as const

function Workspaces() {
  const [page, setPage] = useState(1)
  const change = useCallback((next: number) => setPage(next), [])
  const workspace = WORKSPACES[page - 1] ?? WORKSPACES[0]
  const open = useCallback(() => toast.success(`Switched to ${workspace.name}`), [workspace.name])
  return (
    <div className="flex w-full max-w-[360px] flex-col gap-5">
      <Carousel aria-label="Workspaces" page={page} onPageChange={change}>
        <CarouselViewport>
          <CarouselContent>
            {WORKSPACES.map((item) => (
              <CarouselItem key={item.id}>
                <NameCard
                  name={item.name}
                  color={item.color}
                  count={item.members}
                  countLabel="members"
                  status={LIVE}
                />
              </CarouselItem>
            ))}
          </CarouselContent>
        </CarouselViewport>
        <CarouselControls>
          <CarouselPrevious />
          <CarouselDots count={WORKSPACES.length} />
          <CarouselNext />
        </CarouselControls>
      </Carousel>
      <Button block onClick={open}>
        Open {workspace.name}
        <ArrowRightIcon aria-hidden="true" />
      </Button>
    </div>
  )
}

const FEATURES = [
  { title: "Projects", detail: "12 active", Icon: FolderKanbanIcon, tint: "bg-accent-100 text-accent-700" },
  { title: "Reports", detail: "Weekly on Monday", Icon: BarChart3Icon, tint: "bg-info-tint text-info-fg" },
  { title: "Invoices", detail: "3 due this week", Icon: ReceiptIcon, tint: "bg-valid-tint text-valid-fg" },
  { title: "Calendar", detail: "Design review at 14:00", Icon: CalendarIcon, tint: "bg-warning-tint text-warning-fg" },
  { title: "Files", detail: "42 GB of 100 GB", Icon: FileTextIcon, tint: "bg-danger-tint text-danger-fg" },
  { title: "Messages", detail: "5 unread", Icon: MessagesSquareIcon, tint: "bg-field text-fg" }
] as const

const QUOTES = [
  {
    quote: "We replaced three internal dashboards in a week. The tables alone saved us a sprint.",
    name: "Lee Robinson",
    username: "leerob",
    role: "Developer relations"
  },
  {
    quote: "Every component already looks finished, so our reviews are about the product, not the padding.",
    name: "Emil Kowalski",
    username: "emilkowalski",
    role: "Design engineer"
  },
  {
    quote: "Keyboard support everywhere. Our support team lives in the data table now.",
    name: "Tanner Linsley",
    username: "tannerlinsley",
    role: "Library author"
  }
] as const

const PROPS = [
  { name: "page / defaultPage", type: "number", description: "Carousel: current page, from 1." },
  {
    name: "slidesPerPage",
    type: "number | \"auto\"",
    description: "Carousel: how many slides one page holds."
  },
  { name: "loop", type: "boolean", description: "Carousel: wrap from last to first." },
  {
    name: "defaultPlaying / interval",
    type: "boolean / number",
    description: "Carousel: rotate on its own; pauses on hover."
  },
  { name: "count", type: "number", description: "CarouselDots: how many pages to draw." },
  {
    name: "CarouselControls",
    type: "ReactNode",
    description: "The row under the slides: arrows and dots."
  }
] as const

export default function CarouselPage() {
  return (
    <>
      <Section title="Workspaces">
        <Preview
          height="xl"
          code={`<Carousel aria-label="Workspaces">\n  <CarouselViewport>\n    <CarouselContent>…</CarouselContent>\n  </CarouselViewport>\n  <CarouselControls>\n    <CarouselPrevious />\n    <CarouselDots count={3} />\n    <CarouselNext />\n  </CarouselControls>\n</Carousel>`}
        >
          <Workspaces />
        </Preview>
      </Section>

      <Section title="Several per page">
        <Preview height="lg" code={`<Carousel slidesPerPage={3}>…</Carousel>`}>
          <Carousel aria-label="Features" slidesPerPage={3} className="max-w-[560px]">
            <CarouselViewport>
              <CarouselContent className="gap-3">
                {FEATURES.map((item) => (
                  <CarouselItem key={item.title} className="basis-[calc((100%-1.5rem)/3)]">
                    <div className="flex h-36 flex-col rounded-xl bg-bg p-4 shadow-hairline">
                      <span className={`mb-auto grid size-9 place-items-center rounded-lg ${item.tint}`}>
                        <item.Icon aria-hidden="true" className="size-[18px]" />
                      </span>
                      <span className="font-semibold">{item.title}</span>
                      <span className="truncate text-sm text-fg-muted">{item.detail}</span>
                    </div>
                  </CarouselItem>
                ))}
              </CarouselContent>
            </CarouselViewport>
            <CarouselControls>
              <CarouselPrevious />
              <CarouselDots count={Math.ceil(FEATURES.length / 3)} />
              <CarouselNext />
            </CarouselControls>
          </Carousel>
        </Preview>
      </Section>

      <Section title="Autoplay" lead="Rotates on its own and pauses on hover.">
        <Preview height="lg" code={`<Carousel loop defaultPlaying interval={5000}>…</Carousel>`}>
          <Carousel aria-label="What teams say" loop defaultPlaying interval={5000} className="max-w-[440px]">
            <CarouselViewport>
              <CarouselContent>
                {QUOTES.map((item) => (
                  <CarouselItem key={item.username}>
                    <figure className="flex h-full flex-col gap-4 rounded-2xl bg-bg p-6 shadow-card dark:bg-bg-2">
                      <QuoteIcon aria-hidden="true" className="size-5 text-icon" />
                      <blockquote className="m-0 text-[17px] leading-[26px] font-medium text-fg">
                        {item.quote}
                      </blockquote>
                      <figcaption className="mt-auto flex items-center gap-3">
                        <Avatar name={item.name} src={avatar(item.username)} />
                        <span className="flex flex-col">
                          <span className="text-sm font-semibold">{item.name}</span>
                          <span className="text-sm text-fg-muted">{item.role}</span>
                        </span>
                      </figcaption>
                    </figure>
                  </CarouselItem>
                ))}
              </CarouselContent>
            </CarouselViewport>
            <CarouselControls>
              <CarouselPrevious />
              <CarouselDots count={QUOTES.length} />
              <CarouselNext />
            </CarouselControls>
          </Carousel>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
