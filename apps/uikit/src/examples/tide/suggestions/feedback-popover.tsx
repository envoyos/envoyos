import { Popover, PopoverContent, PopoverTitle } from "@envoyos/ui/popover"
import type { ReactNode } from "react"

export interface FeedbackProps {
  readonly anchor: HTMLElement | null
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
}

export function FeedbackPopover({ anchor, open, onOpenChange, title, children }: FeedbackProps & {
  readonly title: string
  readonly children: ReactNode
}) {
  if (!open || !anchor) return null
  return (
    <Popover open={open} onOpenChange={onOpenChange} presentation="popover">
      <PopoverContent
        anchor={anchor}
        finalFocus={anchor}
        align="end"
        showClose
        className="flex w-[360px] flex-col gap-3 rounded-2xl p-4"
      >
        <PopoverTitle className="pe-8 text-[15px] leading-6 font-bold">{title}</PopoverTitle>
        {children}
      </PopoverContent>
    </Popover>
  )
}
