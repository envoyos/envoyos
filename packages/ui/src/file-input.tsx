/**
 * The browser file chooser for drop zones, picture labels and upload buttons.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps } from "react"

import { cn } from "./lib/cn.ts"

/**
 * Leave the file list under browser control so a caller can clear a selection through the ref.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FileInput({ className, ...props }: Omit<ComponentProps<"input">, "type" | "value" | "defaultValue">) {
  return (
    <input
      {...props}
      type="file"
      className={cn(
        "focus-ring file:me-2 file:rounded-full file:bg-field file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-fg disabled:opacity-45",
        className
      )}
    />
  )
}
