/**
 * Typography example: tabular figures at three sizes that morph as the value changes.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { ArrowDownRightIcon, ArrowUpRightIcon } from "@envoyos/ui/icons"
import { TextMorph } from "@envoyos/ui/text-morph"

// Each press moves to the next value, so the digits change both up and down.
const VALUES = [4812, 5306, 4977, 12480, 9631]

const SIZES = [
  { name: "44", className: "text-[44px] leading-none font-semibold tracking-[-0.03em]" },
  { name: "28", className: "text-[28px] leading-none font-semibold tracking-[-0.02em]" },
  { name: "16", className: "text-base leading-none font-medium" }
]

const NUMBER = new Intl.NumberFormat("en")
const CHANGE = new Intl.NumberFormat("en", { signDisplay: "exceptZero" })

/**
 * Tabular figures at three sizes that morph as the value changes.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Numbers() {
  const [index, setIndex] = useState(0)

  const value = VALUES[index] ?? 0
  const change = index === 0 ? 0 : value - (VALUES[index - 1] ?? 0)

  return (
    <div className="flex w-full flex-col gap-6 rounded-2xl bg-bg p-8 shadow-hairline">
      {SIZES.map((size) => (
        <div key={size.name} className="flex items-baseline gap-4">
          <span className="w-8 shrink-0 font-mono text-[11px] text-fg-subtle">{size.name}</span>
          <TextMorph className={`tabular whitespace-nowrap ${size.className}`}>{NUMBER.format(value)}</TextMorph>
          {size.name === "44" && change !== 0 ?
            (
              // An arrow and a sign carry the direction, so color is never the only cue.
              <span
                className={`inline-flex items-center gap-0.5 text-sm font-medium tabular ${
                  change > 0 ? "text-valid-fg" : "text-danger-fg"
                }`}
              >
                {change > 0 ?
                  <ArrowUpRightIcon aria-hidden="true" className="size-3.5" /> :
                  <ArrowDownRightIcon aria-hidden="true" className="size-3.5" />}
                {CHANGE.format(change)}
              </span>
            ) :
            null}
        </div>
      ))}
      <Button
        variant="secondary"
        size="sm"
        className="self-start"
        onClick={() => setIndex((index + 1) % VALUES.length)}
      >
        Change
      </Button>
    </div>
  )
}
