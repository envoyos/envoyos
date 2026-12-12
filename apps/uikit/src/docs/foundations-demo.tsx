import { type ReactNode, useCallback, useState } from "react"

import { RotateCcwIcon } from "@envoyos/ui/icons"

/** Remounts its children on demand so a one-shot animation can be watched again. */
export function Replay({
  children,
  label = "Replay"
}: {
  readonly children: ReactNode
  readonly label?: string
}) {
  const [key, setKey] = useState(0)
  const replay = useCallback(() => setKey((value) => value + 1), [])
  return (
    <div className="relative flex w-full flex-col items-center gap-6">
      <div key={key} className="flex w-full flex-wrap items-center justify-center gap-6">
        {children}
      </div>
      <button
        type="button"
        onClick={replay}
        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-bg px-3 text-[13px] font-medium text-fg-muted shadow-hairline transition-[color,scale] hover:text-ink active:scale-95 focus-ring"
      >
        <RotateCcwIcon className="size-3.5" aria-hidden="true" />
        {label}
      </button>
    </div>
  )
}
