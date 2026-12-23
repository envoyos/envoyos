/**
 * Page navigation with a current-page pill that slides between pages. Wraps the UI SDK pagination.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Pagination as PaginationRoot,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationList,
  PaginationNext,
  PaginationPrevious
} from "@ui-sdk/react/pagination"
import { LayoutGroup, m, MotionConfig } from "motion/react"
import { type ComponentProps, useCallback, useId } from "react"

import { useHapticHandler } from "./haptics.tsx"
import { ChevronLeftIcon, ChevronRightIcon } from "./icons.tsx"
import { useUiLabels } from "./labels.tsx"
import { cn } from "./lib/cn.ts"
import { KitMotion } from "./lib/lazy-motion.tsx"
import { spring } from "./lib/motion.ts"

type RootProps = ComponentProps<typeof PaginationRoot>

/**
 * Props for `Pagination`. `labels` shows the words "Previous" and "Next" beside the arrows, and defaults to
 * `false`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type PaginationProps = Omit<RootProps, "className" | "children"> & {
  readonly className?: string
  /** Show "Previous" and "Next" beside the arrows. */
  readonly labels?: boolean
}

const cell =
  "relative isolate grid h-7 min-w-7 place-items-center rounded-sm px-1 text-[13px] font-medium tabular text-fg-muted no-underline outline-none transition-[background-color,color] duration-150 not-data-current:hover:bg-hover not-data-current:hover:text-fg not-data-current:active:bg-pressed focus-ring data-current:text-on-ink max-sm:h-9 max-sm:min-w-9 max-sm:px-1 @max-[340px]/pager:min-w-7"

const step =
  "inline-flex h-7 min-w-7 items-center justify-center gap-1 rounded-sm px-2.5 text-[13px] font-medium text-fg no-underline outline-none transition-[background-color,opacity] duration-150 hover:duration-0 hover:bg-hover active:bg-pressed focus-ring data-disabled:pointer-events-none data-disabled:opacity-30 max-sm:h-9 max-sm:min-w-9 max-sm:px-2 @max-[340px]/pager:min-w-7 @max-[340px]/pager:px-1"

function renderLinkContent(state: { readonly page: number; readonly current: boolean }) {
  return (
    <>
      {state.current ?
        (
          <KitMotion>
            <m.span
              layoutId="pagination-current"
              aria-hidden="true"
              transition={spring.snappy}
              className="absolute inset-0 -z-10 rounded-[inherit] bg-ink"
            />
          </KitMotion>
        ) :
        null}
      {state.page}
    </>
  )
}

/**
 * The current page's pill slides to the page you pick.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Pagination({ className, labels = false, onPageChange, ...props }: PaginationProps) {
  const id = useId()
  const text = useUiLabels()
  const change = useHapticHandler("selection", onPageChange)
  const renderList = useCallback(
    ({ items }: { readonly items: ReadonlyArray<number | string> }) => (
      <>
        <PaginationItem>
          <PaginationPrevious className={step} aria-label={text.previousPage ?? "Previous page"}>
            <ChevronLeftIcon aria-hidden="true" className="size-[18px]" />
            {labels
              ? <span className="pr-1 max-sm:sr-only @max-[400px]/pager:sr-only">{text.previous ?? "Previous"}</span>
              : null}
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
              <PaginationEllipsis className="grid h-7 w-7 place-items-center text-fg-subtle max-sm:h-9 max-sm:w-9 @max-[340px]/pager:w-7" />}
          </PaginationItem>
        ))}
        <PaginationItem>
          <PaginationNext className={step} aria-label={text.nextPage ?? "Next page"}>
            {labels
              ? <span className="pl-1 max-sm:sr-only @max-[400px]/pager:sr-only">{text.next ?? "Next"}</span>
              : null}
            <ChevronRightIcon aria-hidden="true" className="size-[18px]" />
          </PaginationNext>
        </PaginationItem>
      </>
    ),
    [labels, text]
  )

  return (
    <PaginationRoot
      aria-label={text.pagination ?? "Pagination"}
      {...props}
      onPageChange={change}
      // A size container takes no width from its content, so inside a shrink-to-fit parent, like a centering
      // inline-flex row, it would collapse to 0 px. The minimum keeps the pager on screen there.
      className={cn("@container/pager flex w-full min-w-[16rem] justify-center", className)}
    >
      <MotionConfig reducedMotion="user">
        <LayoutGroup id={id}>
          <PaginationList className="m-0 flex min-w-0 list-none items-center gap-1 overflow-x-auto p-1 [scrollbar-width:none] max-sm:gap-0.5 @max-[340px]/pager:gap-0">
            {renderList}
          </PaginationList>
        </LayoutGroup>
      </MotionConfig>
    </PaginationRoot>
  )
}
