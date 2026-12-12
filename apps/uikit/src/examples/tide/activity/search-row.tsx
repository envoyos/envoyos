import type { ReactNode } from "react"

import { format } from "date-fns"
import * as DateTime from "effect/DateTime"
import { ExternalLinkIcon, SearchIcon } from "lucide-react"
import type { SearchDone } from "../../domain/activity/Activity.ts"

import { Badge } from "@envoyos/ui/badge"
import { cn } from "@envoyos/ui/lib/cn"

/**
 * The search on X again, as it was made: "Latest" opens the live tab.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const searchUrl = (search: Pick<SearchDone, "query" | "product">): string =>
  `https://x.com/search?q=${encodeURIComponent(search.query)}&src=typed_query${
    search.product === "Latest" ? "&f=live" : ""
  }`

/**
 * A search made on X: what was searched and in which tab, when, a way to run it on X again, then what was opened
 * from it (`children`, usually compact post cards), or a line saying nothing was.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function SearchRow({
  search,
  children,
  className
}: {
  readonly search: SearchDone
  /** The posts opened from it. */
  readonly children?: ReactNode
  readonly className?: string
}) {
  const at = DateTime.toDate(search.at)
  return (
    <li
      data-slot="search-row"
      className={cn("grid grid-cols-[32px_minmax(0,1fr)] gap-x-3 gap-y-3 py-3.5", className)}
    >
      <span aria-hidden="true" className="grid size-8 place-items-center rounded-[10px] bg-bg-3 text-icon-strong">
        <SearchIcon className="size-4" strokeWidth={2} />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <p className="min-w-0 truncate text-[15px] leading-5 font-semibold text-fg">“{search.query}”</p>
          {search.product === null ? null : <Badge size="sm">{search.product}</Badge>}
        </div>
        <p className="flex flex-wrap items-center gap-x-3 text-[13px] leading-[18px] text-fg-muted">
          <time dateTime={at.toISOString()} className="tabular">{format(at, "EEE d MMM, HH:mm")}</time>
          <span>
            {search.opened.length === 0 ?
              "Nothing opened" :
              `${search.opened.length} opened`}
          </span>
          <a
            href={searchUrl(search)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-[3px] font-medium text-accent-700 hover:underline focus-ring dark:text-accent"
          >
            Search on X
            <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
          </a>
        </p>
      </div>
      {children === undefined ? null : <div className="col-start-2 flex min-w-0 flex-col gap-2">{children}</div>}
    </li>
  )
}
