/**
 * Badge example: every tone at every size.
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

const SIZES = ["sm", "md", "lg"] as const

/**
 * Every tone at every size.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function EveryTone() {
  return (
    <div className="flex flex-col items-center gap-3">
      {SIZES.map((size) => (
        <div key={size} className="flex flex-wrap items-center justify-center gap-2">
          {TONES.map((item) => (
            <Badge key={item.tone} tone={item.tone} size={size} dot={item.dot}>
              {item.label}
            </Badge>
          ))}
        </div>
      ))}
    </div>
  )
}
