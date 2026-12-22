/**
 * Badge example: each badge tone, labeled with its name.
 * @stability unstable
 * @since 0.0.1
 */
import { Badge } from "@envoyos/ui/badge"

const TONES = [
  { tone: "live", label: "Published", dot: "pulse" },
  { tone: "paused", label: "Expiring", dot: true },
  { tone: "accent", label: "New", dot: false },
  { tone: "danger", label: "Failed", dot: false },
  { tone: "info", label: "Syncing", dot: true },
  { tone: "neutral", label: "Archived", dot: false },
  { tone: "solid", label: "Pro", dot: false },
  { tone: "outline", label: "Beta", dot: false }
] as const

/**
 * Each badge tone, labeled with its name.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Tones() {
  return TONES.map((item) => (
    <div key={item.tone} className="flex flex-col items-center gap-3">
      <Badge tone={item.tone} dot={item.dot}>
        {item.label}
      </Badge>
      <span className="font-mono text-[11px] text-fg-subtle">{item.tone}</span>
    </div>
  ))
}
