/** Growth's tabs, in order; each is a route under `/growth`. */
export const GROWTH_TABS = [
  { to: "/growth", label: "Overview" },
  { to: "/growth/posts", label: "Posts" },
  { to: "/growth/audience", label: "Audience" },
  { to: "/growth/what-works", label: "What works" },
  { to: "/growth/experiments", label: "Experiments" },
  { to: "/growth/health", label: "Health" },
  { to: "/growth/niche", label: "Niche" }
] as const

export type GrowthTab = (typeof GROWTH_TABS)[number]["to"]

/** The tab a path belongs to: the post page belongs to Posts. `undefined` outside Growth. */
export const tabOf = (pathname: string): GrowthTab | undefined => {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname
  return GROWTH_TABS.find(({ to }) => to === path)?.to ??
    GROWTH_TABS.find(({ to }) => to !== "/growth" && path.startsWith(`${to}/`))?.to
}
