/**
 * The Haptics page of the UI kit catalog. Five vibration patterns for phones that support them.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useState } from "react"

import { Note, Preview, Section } from "../../docs/kit.tsx"
import Setup, { source as setupSource } from "../../examples/haptics/Setup.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Haptics",
  group: "Motion",
  order: 3,
  lead: "Five vibration patterns for phones that support them.",
  uses: ["web-haptics"]
}

const KINDS = [
  { name: "light", type: "12ms, 0.4", source: "Button" },
  {
    name: "selection",
    type: "8ms, 0.25",
    source: "Switch, select"
  },
  {
    name: "success",
    type: "preset",
    source: "Toast"
  },
  {
    name: "nudge",
    type: "preset",
    source: "Destructive confirm"
  },
  { name: "error", type: "preset", source: "Field error" }
] as const

/**
 * Renders the Haptics page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function HapticsPage() {
  const [selected, setSelected] = useState<(typeof KINDS)[number]["name"] | null>(null)

  return (
    <>
      <Section title="Feedback" lead="Try a pattern on a supported phone. A check marks the last one you selected.">
        <div className="divide-y divide-hairline rounded-lg border border-hairline">
          {KINDS.map(({ name, type, source }) => (
            <div key={name} className="flex items-center gap-3 px-4 py-3 text-[13px]">
              <div className="min-w-0 flex-1">
                <div className="font-medium capitalize">{name}</div>
                <div className="text-xs text-fg-muted">{source}</div>
              </div>
              <span className="font-mono text-xs text-fg-subtle">{type}</span>
              <Button
                variant="secondary"
                haptic={name}
                aria-label={"Try " + name}
                aria-pressed={selected === name}
                onClick={() => setSelected(name)}
                className="min-w-14"
              >
                {selected === name ? "✓" : "Try"}
              </Button>
            </div>
          ))}
        </div>
        <Note>Always show a visible result, even when vibration is unavailable.</Note>
      </Section>

      <Section title="Setup" lead="Wrap the app once. Components without a provider stay silent.">
        <Preview height="sm" code={setupSource}>
          <Setup />
        </Preview>
      </Section>
    </>
  )
}
