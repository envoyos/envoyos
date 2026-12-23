/**
 * The sections inside and beside a sidebar: the inset page, header, scrolling content, footer, separator and search.
 * @stability unstable
 * @since 0.0.1
 */
import { m } from "motion/react"
import { type ComponentProps, type FocusEvent, type ReactNode, useCallback, useRef } from "react"
import { flushSync } from "react-dom"

import { SearchIcon } from "./icons.tsx"
import { useUiLabels } from "./labels.tsx"
import { cn } from "./lib/cn.ts"
import { KitMotion } from "./lib/lazy-motion.tsx"
import { useSidebar } from "./lib/sidebar-state.ts"

/**
 * The page beside the sidebar.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SidebarInset({ className, ...props }: ComponentProps<"main">) {
  return (
    <main
      {...props}
      data-slot="sidebar-inset"
      className={cn("relative flex min-w-0 flex-1 flex-col bg-bg", className)}
    />
  )
}

/**
 * Top section of a sidebar. It does not scroll.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SidebarHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      data-slot="sidebar-header"
      className={cn("flex shrink-0 flex-col gap-2 p-3", className)}
    />
  )
}

/**
 * Bottom section of a sidebar, pinned below the content and set off by a hairline.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SidebarFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      data-slot="sidebar-footer"
      className={cn(
        "mt-auto flex shrink-0 flex-col gap-2 p-3 shadow-[inset_0_1px_0_var(--color-hairline)]",
        className
      )}
    />
  )
}

/**
 * The scrolling middle. It tells motion it scrolls, so the active pill measures correctly.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SidebarContent({
  className,
  children,
  ...props
}: Omit<ComponentProps<"div">, "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart" | "style">) {
  return (
    <KitMotion>
      <m.div
        {...props}
        layoutScroll
        data-slot="sidebar-content"
        className={cn(
          "flex min-h-0 flex-1 flex-col gap-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3 pb-6",
          className
        )}
      >
        {children}
      </m.div>
    </KitMotion>
  )
}

/**
 * A divider between groups in a sidebar.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SidebarSeparator({ className, ...props }: ComponentProps<"hr">) {
  return (
    <hr
      {...props}
      data-slot="sidebar-separator"
      className={cn("mx-3 my-1 h-px shrink-0 border-0 bg-hairline", className)}
    />
  )
}

/**
 * Props for `SidebarSearch`. `end` shows a hint such as a shortcut and hides in the rail.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SidebarSearchProps = Omit<ComponentProps<"input">, "size"> & {
  /** A hint at the end of the field, like a `Kbd`. Hidden in the rail. */
  readonly end?: ReactNode
}

/**
 * A search field for filtering the sidebar. In the icon rail it shrinks to its icon; focusing it
 * there expands the sidebar first, so you can type straight away. Leaving it empty collapses the
 * sidebar again, so tabbing past the search keeps the rail.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SidebarSearch({
  className,
  end,
  onFocus,
  onBlur,
  placeholder,
  "aria-label": ariaLabel,
  ...props
}: SidebarSearchProps) {
  const labels = useUiLabels()
  const { collapsed, setOpen } = useSidebar()
  // Set while the sidebar is open only because the search took focus in the rail.
  const peeked = useRef(false)
  const focus = useCallback(
    (event: FocusEvent<HTMLInputElement>) => {
      onFocus?.(event)
      if (!collapsed) return

      peeked.current = true
      // Commit the expanded layout before the caret shows, so typing never happens in the rail.
      flushSync(() => setOpen(true))
    },
    [collapsed, onFocus, setOpen]
  )
  const blur = useCallback(
    (event: FocusEvent<HTMLInputElement>) => {
      onBlur?.(event)
      if (!peeked.current) return

      peeked.current = false
      if (event.currentTarget.value === "") setOpen(false)
    },
    [onBlur, setOpen]
  )

  return (
    <label
      data-slot="sidebar-search"
      className={cn(
        "flex h-9 w-full shrink-0 cursor-text items-center gap-3 overflow-hidden rounded-sm bg-field px-3 text-sm shadow-hairline text-fg group-data-[mobile]/sidebar:h-11 group-data-[mobile]/sidebar:rounded-md group-data-[mobile]/sidebar:text-base",
        "transition-[background-color,box-shadow] duration-150 ease-out hover:bg-field-2/60",
        "focus-within:bg-bg focus-within:shadow-[inset_0_0_0_1px_var(--color-border),var(--shadow-focus)] focus-within:outline-hidden focus-within:hover:bg-bg",
        className
      )}
    >
      <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-icon" />
      <input
        {...props}
        type="search"
        placeholder={placeholder ?? labels.search ?? "Search"}
        aria-label={ariaLabel ?? labels.search ?? "Search"}
        onFocus={focus}
        onBlur={blur}
        className="min-w-0 flex-1 bg-transparent tracking-[-0.011em] outline-none placeholder:text-fg-subtle group-data-[collapsible=icon]/sidebar:opacity-0 [&::-webkit-search-cancel-button]:appearance-none"
      />
      {end ? <span className="shrink-0 group-data-[collapsible=icon]/sidebar:hidden">{end}</span> : null}
    </label>
  )
}
