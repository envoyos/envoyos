import { type ReactNode, useId } from "react"

import { formatDistanceStrict } from "date-fns"
import * as DateTime from "effect/DateTime"
import { ExternalLinkIcon } from "lucide-react"
import type { OpenedLink } from "../../domain/activity/Activity.ts"

import { cn } from "@envoyos/ui/lib/cn"
import { LinkCard } from "../post/link-card.tsx"

/** Where a link goes, as people say it: the host without `www.`. */
export const domainOf = (href: string): string => URL.parse(href)?.hostname.replace(/^www\./, "") ?? href

function Opened({ link, now }: { readonly link: OpenedLink; readonly now: Date }) {
  const author = link.post?.author ?? null
  const at = DateTime.toDate(link.at)
  return (
    <li className="flex min-w-0 flex-col gap-1.5">
      {link.linkCard !== null && link.linkCard.url !== null ?
        <LinkCard card={link.linkCard} /> :
        (
          <a
            href={link.href}
            target="_blank"
            rel="noreferrer"
            className="flex min-w-0 items-center gap-2 rounded-2xl bg-bg px-3.5 py-3 text-[14px] text-fg shadow-hairline transition-[background-color,scale] duration-150 ease-quick-out hover:bg-bg-2 focus-ring active:scale-[0.99] dark:bg-bg-2 dark:hover:bg-bg-3"
          >
            <ExternalLinkIcon aria-hidden="true" className="size-4 shrink-0 text-icon" />
            <span className="truncate">{link.href.replace(/^https?:\/\//, "")}</span>
          </a>
        )}
      <p className="truncate px-1 text-[13px] leading-[18px] text-fg-muted">
        Opened{" "}
        <time dateTime={at.toISOString()} className="tabular">
          {formatDistanceStrict(at, now, { addSuffix: true })}
        </time>
        {author === null ? "" : `, from @${author.handle}'s post`}
      </p>
    </li>
  )
}

/**
 * The links opened on one site: its name and how many, then each link as its card with when it was opened and from
 * whose post. Phones stack the cards; wider screens put two side by side.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function LinkGroup({
  domain,
  links,
  now,
  icon,
  className
}: {
  readonly domain: string
  readonly links: ReadonlyArray<OpenedLink>
  readonly now: Date
  /** The site's mark; its first letter on a tile by default. */
  readonly icon?: ReactNode
  readonly className?: string
}) {
  const heading = useId()
  return (
    <section data-slot="link-group" aria-labelledby={heading} className={cn("flex flex-col gap-3", className)}>
      <header className="flex items-center gap-2.5 px-0.5">
        <span
          aria-hidden="true"
          className="grid size-7 place-items-center rounded-[8px] bg-bg-3 text-[13px] font-semibold text-fg-muted uppercase"
        >
          {icon ?? domain.slice(0, 1)}
        </span>
        <h3 id={heading} className="min-w-0 truncate text-[15px] leading-5 font-semibold text-fg">{domain}</h3>
        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-bg-3 px-1.5 text-[12px] font-medium text-fg-muted tabular">
          {links.length}
        </span>
      </header>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
        {links.map((link) => <Opened key={`${link.href}-${link.at.epochMilliseconds}`} link={link} now={now} />)}
      </ul>
    </section>
  )
}
