import type { AccountId } from "@envoyos/tide-domain/Ids"
import { Empty } from "@envoyos/tide-ui/empty"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { LinkGroup } from "@envoyos/tide-ui/tide/activity/link-group"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { LinkIcon } from "lucide-react"
import { useMemo } from "react"
import { ListFooter } from "../../../components/ListFooter.tsx"
import { useNow } from "../../../hooks/useNow.ts"
import { usePaged } from "../../../hooks/usePaged.ts"
import { linksPages } from "../atoms/activity.ts"
import { byDomain } from "../model/links.ts"

const CHAIN = <LinkIcon />
const SAMPLE_LINK = (
  <div className="flex flex-col gap-1.5">
    <span className="aspect-[1.91/1] w-full rounded-2xl" />
    <span className="h-[18px] w-3/5">Opened 2h ago</span>
  </div>
)
const SAMPLE = (
  <div className="flex flex-col gap-3">
    <span className="h-7 w-40">example.com</span>
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
      {SAMPLE_LINK}
      {SAMPLE_LINK}
    </div>
  </div>
)
const MORE = <Skeleton loading label="Loading more links">{SAMPLE}</Skeleton>

/** The links the user opened from X, as an automatic reading list: by site, each as its card. */
export function LinksView({ account }: { readonly account: AccountId }) {
  const now = new Date(useNow(60_000))
  const list = usePaged(linksPages.pages, linksPages.page, JSON.stringify({ account }))
  const groups = useMemo(() => list.items === undefined ? undefined : byDomain(list.items), [list.items])

  if (list.failed) return <LoadProblem onRetry={list.retry}>Couldn't load your links.</LoadProblem>
  if (groups === undefined) return <Skeleton loading label="Loading your links">{SAMPLE}</Skeleton>
  if (groups.length === 0) {
    return (
      <Empty
        icon={CHAIN}
        title="No links opened yet"
        description="Links you open from posts on X collect here, grouped by site."
      />
    )
  }
  return (
    <div className="flex flex-col gap-8">
      {groups.map((group) => <LinkGroup key={group.domain} domain={group.domain} links={group.links} now={now} />)}
      <ListFooter list={list} loading={MORE} problem="Couldn't load more links." />
    </div>
  )
}
