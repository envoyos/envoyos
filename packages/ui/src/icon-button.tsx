/**
 * A button that shows only an icon, with a tooltip that repeats its name.
 * @stability unstable
 * @since 0.0.1
 */
import type { MouseEvent } from "react"

import type { ButtonActionDetails } from "@ui-sdk/react/button"

import { Button, type ButtonProps } from "./button.tsx"
import { cn } from "./lib/cn.ts"
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip.tsx"

/**
 * Props for `IconButton`: a `Button`'s, less its size, variant and shape.
 * @category models
 * @stability unstable
 * @since 0.0.1
 */
export type IconButtonProps = Omit<ButtonProps, "aria-label" | "size" | "variant" | "shape" | "onClick"> & {
  readonly onClick?: (event: MouseEvent<HTMLButtonElement>, details: ButtonActionDetails) => unknown
  /** Names the button for screen readers and fills the tooltip. */
  readonly "aria-label": string
  readonly shortcut?: string
  readonly variant?: "ghost" | "raised"
}

/**
 * A `Button size="icon"` with a tooltip that repeats its accessible name, so pointer hints and keyboard names stay in
 * sync. It takes the kit focus ring and haptics from `Button`; the icon keeps the size it is given.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function IconButton(
  { "aria-label": label, className, shortcut, variant = "ghost", onClick, ...props }: IconButtonProps
) {
  return (
    <Tooltip {...(shortcut ? { shortcut } : {})}>
      <TooltipTrigger
        render={
          <Button
            type="button"
            {...props}
            // Always a <button>, so the event's target is one.
            {...(onClick ? { onClick: onClick as NonNullable<ButtonProps["onClick"]> } : {})}
            aria-label={label}
            size="icon"
            variant={variant === "raised" ? "secondary" : "ghost"}
            shape={variant === "raised" ? "pill" : "rounded"}
            className={cn(
              "text-fg-muted [&_svg]:size-auto",
              variant === "ghost" && "hover:text-ink aria-pressed:bg-selected aria-pressed:text-ink",
              className
            )}
          />
        }
      />
      <TooltipContent showShortcut={!!shortcut}>{label}</TooltipContent>
    </Tooltip>
  )
}
