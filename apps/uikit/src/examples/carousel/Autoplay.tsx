/**
 * Carousel example: release notes that rotate on their own, with a button to pause them.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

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
import { PauseIcon, PlayIcon } from "@envoyos/ui/icons"
import { IllustrationBackups, IllustrationDocuments, IllustrationProjects } from "@envoyos/ui/illustrations/workspace"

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

/**
 * Release notes that rotate on their own, with a button to pause them.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Autoplay() {
  // Slides that move on their own are motion, so a reader who asks for less starts paused.
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches)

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
          {playing ? <PauseIcon aria-hidden="true" /> : <PlayIcon aria-hidden="true" />}
        </Button>
        <CarouselNext />
      </CarouselControls>
    </Carousel>
  )
}
