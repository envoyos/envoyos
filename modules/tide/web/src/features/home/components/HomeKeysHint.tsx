import { Kbd } from "@envoyos/tide-ui/kbd"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@envoyos/tide-ui/popover"
import { KeyboardIcon } from "lucide-react"
import { HOME_KEYS } from "../model/keys.ts"

/** Suggestions' single-key shortcuts, listed in a popover behind a keyboard icon. Hidden on touch screens. */
export function HomeKeysHint() {
  return (
    <Popover>
      <PopoverTrigger
        variant="ghost"
        size="icon-sm"
        shape="pill"
        aria-label="Keyboard shortcuts"
        className="text-fg-muted hover:text-fg max-sm:hidden pointer-coarse:hidden"
      >
        <KeyboardIcon aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-[240px] flex-col gap-2 p-3">
        <PopoverTitle className="px-1 text-[14px] font-semibold">Shortcuts</PopoverTitle>
        <ul className="flex flex-col">
          {HOME_KEYS.map((entry) => (
            <li key={entry.key} className="flex h-8 items-center justify-between gap-3 px-1 text-[14px] text-fg">
              {entry.label}
              <Kbd>{entry.key}</Kbd>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
