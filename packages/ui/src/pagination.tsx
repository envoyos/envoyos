import { type ComponentProps, useCallback, useId } from "react"

import {
  Pagination as PaginationRoot,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationList,
  PaginationNext,
  PaginationPrevious
} from "@ui-sdk/react/pagination"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { LayoutGroup, motion, MotionConfig } from "motion/react"

import { useHaptics } from "./haptics.tsx"
import { cn } from "./lib/cn.ts"
import { spring } from "./lib/motion.ts"

type RootProps = ComponentProps<typeof PaginationRoot>

export type PaginationProps = Omit<RootProps, "className" | "children"> & {
  readonly className?: string
  /** Show "Previous" and "Next" beside the arrows. */
  readonly labels?: boolean
}

// 40px cells; 36px on phones, where seven pages (three-digit ones too) and two steps fit a 358px column.
const cell =
  "relative isolate grid h-10 min-w-10 place-items-center rounded-md px-2 text-[15px] font-medium tabular text-fg-muted no-underline outline-none transition-[background-color,color,scale] duration-150 not-data-current:hover:bg-hover not-data-current:hover:text-fg not-data-current:active:bg-pressed active:scale-90 focus-ring data-current:text-on-ink max-sm:h-9 max-sm:min-w-9 max-sm:px-1 motion-reduce:active:scale-100"

const step =
  "inline-flex h-10 min-w-10 items-center justify-center gap-1 rounded-md px-2.5 text-[15px] font-medium text-fg no-underline outline-none transition-[background-color,opacity,scale] duration-150 hover:bg-hover active:scale-95 active:bg-pressed focus-ring data-disabled:pointer-events-none data-disabled:opacity-30 max-sm:h-9 max-sm:min-w-9 max-sm:px-2 motion-reduce:active:scale-100"

function renderLinkContent(state: { readonly page: number; readonly current: boolean }) {
  return (
    <>
      {state.current ?
        (
          <motion.span
            layoutId="pagination-current"
            aria-hidden="true"
            transition={spring.snappy}
            className="absolute inset-0 -z-10 rounded-[inherit] bg-ink"
          />
        ) :
        null}
      {state.page}
    </>
  )
}

/** The current page's pill slides to the page you pick. */
export function Pagination({ className, labels = false, onPageChange, ...props }: PaginationProps) {
  const id = useId()
  const haptic = useHaptics()
  const change = useCallback<NonNullable<RootProps["onPageChange"]>>(
    (page, details) => {
      haptic("selection")
      onPageChange?.(page, details)
    },
    [haptic, onPageChange]
  )
  const renderList = useCallback(
    ({ items }: { readonly items: ReadonlyArray<number | string> }) => (
      <>
        <PaginationItem>
          <PaginationPrevious className={step} aria-label="Previous page">
            <ChevronLeftIcon aria-hidden="true" className="size-[18px]" />
            {labels ? <span className="pr-1 max-sm:sr-only">Previous</span> : null}
          </PaginationPrevious>
        </PaginationItem>
        {items.map((item) => (
          <PaginationItem key={item}>
            {typeof item === "number" ?
              (
                <PaginationLink page={item} className={cell}>
                  {renderLinkContent}
                </PaginationLink>
              ) :
              // As wide as a page cell: the list swaps cells for ellipses as you page, and must not change width.
              <PaginationEllipsis className="grid h-10 w-10 place-items-center text-fg-subtle max-sm:h-9 max-sm:w-9" />}
          </PaginationItem>
        ))}
        <PaginationItem>
          <PaginationNext className={step} aria-label="Next page">
            {labels ? <span className="pl-1 max-sm:sr-only">Next</span> : null}
            <ChevronRightIcon aria-hidden="true" className="size-[18px]" />
          </PaginationNext>
        </PaginationItem>
      </>
    ),
    [labels]
  )
  return (
    <PaginationRoot
      aria-label="Pagination"
      {...props}
      onPageChange={change}
      className={cn("flex", className)}
    >
      <MotionConfig reducedMotion="user">
        <LayoutGroup id={id}>
          <PaginationList className="m-0 flex list-none items-center gap-1 p-0 max-sm:gap-0.5">
            {renderList}
          </PaginationList>
        </LayoutGroup>
      </MotionConfig>
    </PaginationRoot>
  )
}
