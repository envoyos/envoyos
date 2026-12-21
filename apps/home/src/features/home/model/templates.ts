/**
 * Names, icons and colors of Home's personal widget templates.
 * @stability unstable
 * @since 0.0.1
 */
import { ClockIcon, Link2, NotebookIcon, TimerIcon } from "@envoyos/ui/icons"

import type { PersonalWidget } from "./widgets.ts"

/** @internal */
export const templates = {
  note: { name: "Sticky note", icon: NotebookIcon, color: "text-amber-600 dark:text-amber-400" },
  clock: { name: "World clock", icon: ClockIcon, color: "text-blue-600 dark:text-blue-400" },
  countdown: { name: "Countdown", icon: TimerIcon, color: "text-violet-600 dark:text-violet-400" },
  links: { name: "Quick links", icon: Link2, color: "text-teal-600 dark:text-teal-400" }
} satisfies Record<PersonalWidget["kind"], { name: string; icon: typeof ClockIcon; color: string }>

/** @internal */
export type Draft = PersonalWidget | Pick<PersonalWidget, "kind">
