// Links opened from X, grouped by the site they went to.
import type { OpenedLink } from "@envoyos/tide-domain/activity/Activity"

const hostOf = (href: string): string => URL.parse(href)?.hostname.replace(/^www\./, "") ?? href

/** One site and the links opened on it, newest first. */
export interface DomainLinks {
  readonly domain: string
  readonly links: ReadonlyArray<OpenedLink>
}

/**
 * The links (newest first) by site: the site opened most often first, ties by the most recent. A link card's domain
 * names the site when X gave one; the link's host otherwise.
 */
export const byDomain = (links: ReadonlyArray<OpenedLink>): ReadonlyArray<DomainLinks> => {
  const groups = new Map<string, Array<OpenedLink>>()
  for (const link of links) {
    const domain = link.linkCard?.domain ?? hostOf(link.href)
    const group = groups.get(domain)
    if (group === undefined) groups.set(domain, [link])
    else group.push(link)
  }
  return [...groups.entries()]
    .map(([domain, entries]) => ({ domain, links: entries }))
    .sort((a, b) =>
      b.links.length - a.links.length || b.links[0]!.at.epochMilliseconds - a.links[0]!.at.epochMilliseconds
    )
}
