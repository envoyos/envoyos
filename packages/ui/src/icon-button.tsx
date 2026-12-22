import { Button, type ButtonProps } from "./button.tsx"
import { cn } from "./lib/cn.ts"
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip.tsx"

export type IconButtonProps = Omit<ButtonProps, "aria-label" | "size" | "variant" | "shape"> & {
  /** Names the button for screen readers and fills the tooltip. */
  readonly "aria-label": string
  readonly shortcut?: string
  readonly variant?: "ghost" | "raised"
}

/**
 * A `Button size="icon"` with a tooltip that repeats its accessible name, so pointer hints and keyboard names stay in
 * sync. It takes the kit focus ring and haptics from `Button`; the icon keeps the size it is given.
 */
export function IconButton(
  { "aria-label": label, className, shortcut, variant = "ghost", ...props }: IconButtonProps
) {
  return (
    <Tooltip {...(shortcut ? { shortcut } : {})}>
      <TooltipTrigger
        render={
          <Button
            type="button"
            {...props}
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
