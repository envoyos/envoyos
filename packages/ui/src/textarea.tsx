import type { ComponentProps } from "react"

import { Textarea as TextareaPrimitive } from "@ui-sdk/react/textarea"

import { fieldSurface } from "./input.tsx"
import { cn } from "./lib/cn.ts"

export type TextareaProps = Omit<ComponentProps<typeof TextareaPrimitive>, "className"> & {
  readonly className?: string
  /** Text size and corner radius, matching an `Input` of the same size. */
  readonly size?: "sm" | "md" | "lg"
}

/** Grows with its text by default, between three lines and 240px, then scrolls. */
export function Textarea({ className, autoResize = true, size = "md", ...props }: TextareaProps) {
  return (
    <TextareaPrimitive
      {...props}
      autoResize={autoResize}
      className={cn(
        fieldSurface({ size }),
        "h-auto min-h-[104px] max-h-60 resize-none px-4 py-3 leading-[22px] tracking-[-0.011em] placeholder:text-fg-subtle",
        className
      )}
    />
  )
}
