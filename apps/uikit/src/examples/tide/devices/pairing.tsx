import { type ReactNode, useState } from "react"

import { CheckIcon, TimerIcon } from "lucide-react"
import { useInterval } from "usehooks-ts"
import { formatPairingCode, type PairingCode as Code } from "../../domain/devices/Pairing.ts"

import { Button } from "@envoyos/ui/button"
import { cn } from "@envoyos/ui/lib/cn"
import { CopyField } from "../settings/copy-field.tsx"

/**
 * How long a pairing code still works, as a clock: "9:42", "0:05"; `null` once it has run out. Rounded up, so it
 * reads "0:01" in its last second and never "0:00" while the code still works.
 *
 * @since 0.0.0
 * @category formatting
 * @stability unstable
 */
export const pairingTimeLeft = (now: number, expiresAt: number): string | null => {
  if (expiresAt <= now) return null
  const seconds = Math.ceil((expiresAt - now) / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

// The extension's three scopes, in the order the pairing dialog lists them.
const EXTENSION_SCOPES = [
  { scope: "ingest", label: "Capture", line: "Capture what X loads" },
  { scope: "read", label: "Read", line: "Show tide in X" },
  { scope: "ask", label: "Ask", line: "Ask tide and Check" }
] as const

/**
 * What a paired extension may do, read-only: a chip per scope with its line. The extension always gets all three.
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function ExtensionScopes({ className }: { readonly className?: string }) {
  return (
    <ul aria-label="It may" className={cn("grid gap-2", className)}>
      {EXTENSION_SCOPES.map(({ scope, label, line }) => (
        <li key={scope} className="flex items-center gap-3 text-[13px] leading-[18px] text-fg-muted">
          <span className="inline-flex h-[26px] w-[84px] shrink-0 items-center gap-1.5 rounded-full bg-accent-100 px-2.5 text-xs font-semibold text-accent-700 dark:bg-accent/15 dark:text-accent">
            <CheckIcon aria-hidden="true" className="size-3.5 shrink-0" />
            {label}
          </span>
          {line}
        </li>
      ))}
    </ul>
  )
}

function Step({ n, children }: { readonly n: number; readonly children: ReactNode }) {
  return (
    <li className="grid grid-cols-[22px_minmax(0,1fr)] gap-x-2.5 text-[13px] leading-[22px] text-fg-muted">
      <span
        aria-hidden="true"
        className="grid size-[22px] place-items-center rounded-full bg-bg-3 text-[12px] font-semibold text-fg tabular"
      >
        {n}
      </span>
      <div className="grid min-w-0 gap-2">{children}</div>
    </li>
  )
}

/**
 * A pairing code to type into the extension: the code in large type, how long it still works (ticking each second)
 * and what to do with it, tide's `address` ready to copy. Once it runs out the code is struck through and `onRenew`
 * asks for a new one.
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function PairingCode({ code, expiresAt, address, renewing = false, onRenew }: {
  readonly code: Code
  readonly expiresAt: Date
  /** tide's address, which the extension asks for with the code. */
  readonly address: string
  readonly renewing?: boolean
  readonly onRenew: () => void
}) {
  const [now, setNow] = useState(() => Date.now())
  const left = pairingTimeLeft(now, expiresAt.getTime())
  // A renewed code starts ticking again: `now` stood still once the old one ran out.
  useInterval(() => setNow(Date.now()), left === null ? null : 1000)

  return (
    <div className="grid gap-5">
      <div className="grid justify-items-center gap-2 rounded-[14px] bg-bg-2 px-4 py-5 dark:bg-bg-3">
        <p
          className={cn(
            "font-mono text-[34px] leading-10 font-semibold tracking-[0.12em] tabular select-all sm:text-[40px] sm:leading-12",
            left === null ? "text-fg-muted line-through decoration-2" : "text-fg"
          )}
        >
          {formatPairingCode(code)}
        </p>
        {left === null ?
          (
            <div className="grid justify-items-center gap-3">
              <output className="text-[13px] leading-[18px] text-fg-muted">
                This code ran out. A code works for 10 minutes.
              </output>
              <Button size="sm" loading={renewing} onClick={onRenew}>Get a new code</Button>
            </div>
          ) :
          (
            <p className="inline-flex items-center gap-1.5 text-[13px] leading-[18px] text-fg-muted tabular">
              <TimerIcon aria-hidden="true" className="size-3.5 shrink-0" />
              <span role="timer">Works for {left} more</span>
            </p>
          )}
      </div>
      <ol className={cn("grid gap-3", left === null && "opacity-60")}>
        <Step n={1}>
          <p>Open the tide extension's popup from your browser's toolbar.</p>
        </Step>
        <Step n={2}>
          <p>Enter tide's address:</p>
          <CopyField value={address} label="tide's address" />
        </Step>
        <Step n={3}>
          <p>Enter this code, and the extension connects.</p>
        </Step>
      </ol>
    </div>
  )
}
