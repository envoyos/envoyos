/**
 * Container that joins buttons into one control.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps } from "react"

import { cn } from "./lib/cn.ts"

/**
 * Props for `ButtonGroup`. `orientation` defaults to `horizontal` and `attached` to `true`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type ButtonGroupProps = ComponentProps<"fieldset"> & {
  readonly orientation?: "horizontal" | "vertical"
  /** Space the buttons apart instead of joining them. */
  readonly attached?: boolean
}

/**
 * Joins buttons into one control: inner corners square off and neighbours share a hairline, so
 * the group reads as a single shape.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ButtonGroup({
  className,
  orientation = "horizontal",
  attached = true,
  ...props
}: ButtonGroupProps) {
  return (
    <fieldset
      data-orientation={orientation}
      {...props}
      className={cn(
        // The seam between joined buttons is the page colour at low alpha: it reads on solid fills
        // (light ink, dark white) in both themes and disappears on soft ones.
        "group m-0 inline-flex w-fit min-w-0 isolate border-0 p-0 [--group-seam:color-mix(in_srgb,var(--color-bg)_22%,transparent)]",
        orientation === "vertical" ? "flex-col" : "flex-row",
        !attached && "gap-2",
        // A menu or popover opened from a trigger in the group renders inside it (data-presentation);
        // first and last are counted among the buttons alone, so an open popup never squares off the
        // end button's corners or picks up the group's joins itself.
        attached &&
          orientation === "horizontal" &&
          "*:focus-visible:z-10 [&>:not([data-presentation]):not(:nth-child(1_of_:not([data-presentation])))]:rounded-s-none [&>:not([data-presentation]):not(:nth-last-child(1_of_:not([data-presentation])))]:rounded-e-none [&>:not([data-presentation]):not(:nth-child(1_of_:not([data-presentation])),:focus-visible)]:[box-shadow:inset_1px_0_0_var(--group-seam),var(--tw-shadow,0_0_#0000)] rtl:[&>:not([data-presentation]):not(:nth-child(1_of_:not([data-presentation])),:focus-visible)]:[box-shadow:inset_-1px_0_0_var(--group-seam),var(--tw-shadow,0_0_#0000)]",
        attached &&
          orientation === "vertical" &&
          "*:focus-visible:z-10 [&>:not([data-presentation]):not(:nth-child(1_of_:not([data-presentation])))]:rounded-t-none [&>:not([data-presentation]):not(:nth-last-child(1_of_:not([data-presentation])))]:rounded-b-none [&>:not([data-presentation]):not(:nth-child(1_of_:not([data-presentation])),:focus-visible)]:[box-shadow:inset_0_1px_0_var(--group-seam),var(--tw-shadow,0_0_#0000)]",
        className
      )}
    />
  )
}

/**
 * A thin divider for groups whose buttons share a fill, like two secondary buttons.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ButtonGroupSeparator({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      aria-hidden="true"
      {...props}
      className={cn(
        "w-px shrink-0 self-stretch bg-fg/15 group-data-[orientation=vertical]:h-px group-data-[orientation=vertical]:w-auto",
        className
      )}
    />
  )
}

/**
 * Static text segment styled to sit beside the buttons in a group.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ButtonGroupText({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      {...props}
      className={cn(
        "inline-flex items-center rounded-md bg-field px-3.5 text-[15px] font-medium whitespace-nowrap text-fg-muted",
        className
      )}
    />
  )
}
