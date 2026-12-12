import { type PersonStats, reciprocityLine } from "@envoyos/tide-domain/people/PeopleStats"
import { ArrowLeftRightIcon } from "lucide-react"

/** How a person and one account answered each other over 30 days: "You replied 8 times, they replied twice". */
export function Reciprocity({ stats }: { readonly stats: PersonStats }) {
  return (
    <p className="flex items-start gap-1.5 text-[13px] leading-[18px] text-fg-muted">
      <ArrowLeftRightIcon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
      <span className="text-pretty">{reciprocityLine(stats)} in 30 days.</span>
    </p>
  )
}
