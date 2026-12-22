/**
 * Resizable example: a preview stacked above its build log, resized with a horizontal handle.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { PlayIcon, TerminalIcon } from "@envoyos/ui/icons"
import { Resizable, ResizableHandle, ResizablePanel } from "@envoyos/ui/resizable"

const BUILD_LOG = [
  "Resolving 318 modules",
  "Compiling TypeScript",
  "Bundling 4 entry points",
  "Build finished in 42s, 0 warnings"
] as const

/**
 * A preview stacked above its build log, resized with a horizontal handle.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Build() {
  const [runs, setRuns] = useState(1)

  return (
    <div className="h-72 w-full max-w-[420px] overflow-hidden rounded-xl bg-bg shadow-hairline">
      <Resizable orientation="vertical">
        <ResizablePanel defaultSize={55}>
          <div className="flex h-full flex-col items-center justify-center gap-3 p-4">
            <span className="font-medium">Website preview</span>
            <Button variant="secondary" onClick={() => setRuns(runs + 1)}>
              <PlayIcon aria-hidden="true" />
              Rebuild
            </Button>
          </div>
        </ResizablePanel>
        <ResizableHandle aria-label="Resize preview" />
        <ResizablePanel minSize={20}>
          <div className="flex h-full flex-col gap-1 overflow-auto bg-bg-2 p-4 font-mono text-[13px] text-fg-muted">
            <span className="flex items-center gap-2 font-sans text-[13px] font-medium text-fg-subtle">
              <TerminalIcon aria-hidden="true" className="size-4" />
              Build {runs}
            </span>
            {BUILD_LOG.map((line) => <span key={`${runs}-${line}`}>{line}</span>)}
          </div>
        </ResizablePanel>
      </Resizable>
    </div>
  )
}
