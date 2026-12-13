import type { ComponentProps } from "react"
import { cn } from "./lib/cn.ts"
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip.tsx"

/** Keep pointer hints and keyboard-accessible names in sync. */
export function IconButton(
  { "aria-label": label, children, className, shortcut, variant = "ghost", ...props }: ComponentProps<"button"> & {
    "aria-label": string
    shortcut?: string
    variant?: "ghost" | "raised"
  }
) {
  return (
    <Tooltip {...(shortcut ? { shortcut } : {})}>
      <TooltipTrigger
        render={<button type="button" {...props} aria-label={label} />}
        className={cn(
          "grid size-7 place-items-center text-fg-muted disabled:opacity-45",
          variant === "raised"
            ? "surface-control rounded-full"
            : "rounded-[7px] hover:bg-hover hover:text-ink active:bg-pressed aria-pressed:bg-selected aria-pressed:text-ink",
          className
        )}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent showShortcut={!!shortcut}>{label}</TooltipContent>
    </Tooltip>
  )
}
