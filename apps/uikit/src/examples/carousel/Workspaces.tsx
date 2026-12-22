/**
 * Carousel example: one workspace per slide, with arrows and dots.
 * @stability unstable
 * @since 0.0.1
 */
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
import { IllustrationDeployments, IllustrationViews, IllustrationWorkflows } from "@envoyos/ui/illustrations/workspace"

const WORKSPACES = [
  { name: "Design", detail: "8 projects", Illustration: IllustrationViews, update: "Updated 12m ago" },
  { name: "Engineering", detail: "14 projects", Illustration: IllustrationDeployments, update: "Updated 1h ago" },
  { name: "Operations", detail: "5 projects", Illustration: IllustrationWorkflows, update: "Updated yesterday" }
] as const

/**
 * One workspace per slide, with arrows and dots.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Workspaces() {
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
