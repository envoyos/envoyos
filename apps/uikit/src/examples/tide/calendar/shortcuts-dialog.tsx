// The shortcuts sheet, after calendarcn's (src/lib/keyboard-shortcuts.ts, the `?` sheet), MIT License,
// Copyright (c) 2026 Victor Nogueira. https://github.com/vmnog/calendarcn

import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Kbd, KbdGroup } from "@envoyos/ui/kbd"

const SHORTCUTS: ReadonlyArray<{ readonly keys: ReadonlyArray<string>; readonly label: string }> = [
  { keys: ["T"], label: "Today" },
  { keys: ["J", "→"], label: "Next" },
  { keys: ["K", "←"], label: "Previous" },
  { keys: ["7"], label: "Week" },
  { keys: ["3"], label: "3 days" },
  { keys: ["1"], label: "Day" },
  { keys: ["D"], label: "Show or hide the drafts" },
  { keys: ["Alt", "↑↓"], label: "Move a post 15 minutes" },
  { keys: ["Alt", "←→"], label: "Move a post a day" },
  { keys: ["Delete"], label: "Unschedule a post" },
  { keys: ["Enter"], label: "Place a draft, then schedule it" },
  { keys: ["↑↓", "←→"], label: "Move a draft being placed" },
  { keys: ["="], label: "Zoom in" },
  { keys: ["-"], label: "Zoom out" },
  { keys: ["Esc"], label: "Cancel a drag or a placement" },
  { keys: ["?"], label: "Shortcuts" }
]

export function ShortcutsDialog({
  open,
  expanded,
  phone,
  onOpenChange
}: {
  readonly open: boolean
  readonly expanded: boolean
  readonly phone: boolean
  readonly onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(400px,calc(100%-2rem))]">
        <DialogHeader>
          <DialogTitle>Calendar guide</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <div className="grid grid-cols-[28px_1fr] items-center gap-x-3 gap-y-4 pb-5 text-[14px] leading-5">
            <span className="border-t-2 border-dashed border-fg-muted" />
            <p>Dashed lines connect posts planned together, like a post and a quote from another account.</p>
            <span className="h-5 rounded border border-dashed border-fg-muted" />
            <p>A dashed outline marks a suggested time. The post still needs scheduling.</p>
            <span className="h-5 rounded bg-chart-1/15" />
            <p>Stronger blue shading marks more active hours for your audience.</p>
          </div>
          <details open={expanded} className="border-t border-divider">
            <summary className="cursor-pointer pt-4 pb-2 text-[15px] font-semibold">Keyboard shortcuts</summary>
            <dl className="flex flex-col">
              {SHORTCUTS.filter((shortcut) => !phone || shortcut.keys[0] !== "7").map((shortcut) => (
                <div key={shortcut.label} className="flex h-9 items-center justify-between gap-4">
                  <dt className="text-[14px] text-fg">{shortcut.label}</dt>
                  <dd>
                    <KbdGroup>
                      {shortcut.keys.map((key) => <Kbd key={key} size="sm">{key}</Kbd>)}
                    </KbdGroup>
                  </dd>
                </div>
              ))}
            </dl>
          </details>
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
