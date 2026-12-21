import { Button } from "@envoyos/ui/button"
import {
  Carousel,
  CarouselContent,
  CarouselControls,
  CarouselDots,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  CarouselViewport
} from "@envoyos/ui/carousel"
import {
  BarChart3Icon,
  CalendarIcon,
  FileTextIcon,
  FolderKanbanIcon,
  MessagesSquareIcon,
  PauseIcon,
  PlayIcon,
  ReceiptIcon
} from "@envoyos/ui/icons"
import {
  IllustrationBackups,
  IllustrationDeployments,
  IllustrationDocuments,
  IllustrationProjects,
  IllustrationViews,
  IllustrationWorkflows
} from "@envoyos/ui/illustrations/workspace"
import { useReducedMotion } from "motion/react"
import { useState } from "react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"

import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Carousel",
  group: "Display",
  order: 10,
  lead: "Slides you swipe or page through.",
  uses: ["@ui-sdk/react/carousel"]
}

const WORKSPACES = [
  { name: "Design", detail: "8 projects", Illustration: IllustrationViews, update: "Updated 12m ago" },
  { name: "Engineering", detail: "14 projects", Illustration: IllustrationDeployments, update: "Updated 1h ago" },
  { name: "Operations", detail: "5 projects", Illustration: IllustrationWorkflows, update: "Updated yesterday" }
] as const

function Workspaces() {
  return (
    <Carousel aria-label="Workspaces" className="max-w-sm">
      <CarouselViewport>
        <CarouselContent>
          {WORKSPACES.map((item) => (
            <CarouselItem key={item.name}>
              <div className="overflow-hidden rounded-[10px] border border-hairline bg-panel">
                <div className="grid h-32 place-items-center bg-linear-to-b from-bg-3 to-bg-2">
                  <item.Illustration className="size-24" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-4 py-3 text-xs text-fg-muted">
                  <div className="grid gap-0.5">
                    <strong className="text-sm font-medium text-fg">{item.name}</strong>
                    {item.detail}
                  </div>
                  {item.update}
                </div>
              </div>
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

const UPDATES = [
  {
    title: "Project views",
    detail: "Save a filter to return to the same set of projects.",
    Illustration: IllustrationProjects
  },
  {
    title: "File history",
    detail: "Restore a previous version from the file menu.",
    Illustration: IllustrationDocuments
  },
  { title: "Scheduled backups", detail: "Choose when to back up each workspace.", Illustration: IllustrationBackups }
] as const

function Updates() {
  const reduced = useReducedMotion()
  const [playing, setPlaying] = useState(!reduced)

  return (
    <Carousel
      aria-label="Release notes"
      loop
      playing={playing}
      onPlayingChange={setPlaying}
      interval={5000}
      className="max-w-md"
    >
      <CarouselViewport>
        <CarouselContent>
          {UPDATES.map((item) => (
            <CarouselItem key={item.title}>
              <div className="flex h-full items-center gap-4 rounded-lg border border-hairline bg-panel p-4 [--surface:var(--color-panel)]">
                <item.Illustration className="size-14 sm:size-20" />
                <div>
                  <strong className="font-medium">{item.title}</strong>
                  <p className="mt-1 text-[13px] text-fg-muted">{item.detail}</p>
                </div>
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
      </CarouselViewport>
      <CarouselControls>
        <CarouselPrevious />
        <CarouselDots count={UPDATES.length} />
        <Button
          variant="ghost"
          aria-label={playing ? "Pause rotation" : "Start rotation"}
          onClick={() => setPlaying(!playing)}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </Button>
        <CarouselNext />
      </CarouselControls>
    </Carousel>
  )
}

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
                    <div className="flex h-36 flex-col rounded-lg border border-hairline bg-panel p-2 sm:p-4">
                      <span className={`mb-auto grid size-7 place-items-center rounded-md ${item.tint}`}>
                        <item.Icon aria-hidden="true" className="size-[18px]" />
                      </span>
                      <span className="truncate text-[13px] font-medium">{item.title}</span>
                      <span className="truncate text-xs text-fg-muted">{item.detail}</span>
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
        <Preview
          height="lg"
          code={`<Carousel loop playing={playing} onPlayingChange={setPlaying} interval={5000}>…</Carousel>`}
        >
          <Updates />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
