/**
 * Names, icons and colors of Home's personal widget templates.
 * @stability unstable
 * @since 0.0.1
 */
import { ClockIcon, Link2, NotebookIcon, TimerIcon } from "@envoyos/ui/icons"

import type { PersonalWidget, Widget } from "./widgets.ts"

/** @internal */
export const templates = {
  note: { name: "Sticky note", icon: NotebookIcon, color: "text-amber-600 dark:text-amber-400" },
  clock: { name: "World clock", icon: ClockIcon, color: "text-blue-600 dark:text-blue-400" },
  countdown: { name: "Countdown", icon: TimerIcon, color: "text-violet-600 dark:text-violet-400" },
  links: { name: "Quick links", icon: Link2, color: "text-teal-600 dark:text-teal-400" }
} satisfies Record<PersonalWidget["kind"], { name: string; icon: typeof ClockIcon; color: string }>

/** @internal */
export type Draft = PersonalWidget | Pick<PersonalWidget, "kind">

/**
 * The card the gallery shows for a personal template, or `undefined` for any other widget.
 * @internal
 */
export function sampleCard(key: string): Widget | undefined {
  const card = (widget: PersonalWidget): Widget => ({ source: "personal", id: key, name: widget.name, widget })

  switch (key) {
    case "note":
      return card({ id: key, kind: key, name: "Groceries", text: "Eggs, basil, lemons\nAsk about the oven light" })
    case "clock":
      return card({ id: key, kind: key, name: "Tokyo", zone: "Asia/Tokyo" })
    case "countdown": {
      const date = new Date(Date.now() + 12 * 86400000).toISOString().slice(0, 10)

      return card({ id: key, kind: key, name: "Lisbon trip", date })
    }
    case "links":
      return card({
        id: key,
        kind: key,
        name: "Reading",
        links: [
          { name: "Hacker News", href: "https://news.ycombinator.com" },
          { name: "Are.na", href: "https://www.are.na" },
          { name: "Lobsters", href: "https://lobste.rs" }
        ]
      })
    default:
      return undefined
  }
}
