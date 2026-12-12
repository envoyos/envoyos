import type { SearchDone } from "@envoyos/tide-domain/activity/Activity"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import type { PostCard as PostCardData } from "@envoyos/tide-domain/library/PostCard"
import { Empty } from "@envoyos/tide-ui/empty"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { SearchRow } from "@envoyos/tide-ui/tide/activity/search-row"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { PostCard } from "@envoyos/tide-ui/tide/post/post-card"
import { SearchIcon } from "lucide-react"
import { ListFooter } from "../../../components/ListFooter.tsx"
import { usePostLink } from "../../../components/RouteLinks.tsx"
import { usePaged } from "../../../hooks/usePaged.ts"
import { searchesPages } from "../atoms/activity.ts"

const GLASS = <SearchIcon />
const SAMPLE_ROW = (
  <div className="grid grid-cols-[32px_minmax(0,1fr)] gap-3 py-3.5">
    <span className="size-8 rounded-[10px]" />
    <span className="flex flex-col gap-0.5">
      <span className="h-5 w-2/5">“a search”</span>
      <span className="h-[18px] w-3/5">Mon 7 Dec, 14:05</span>
    </span>
  </div>
)
const SAMPLE = (
  <div className="rounded-[14px] px-4 sm:px-5">
    {SAMPLE_ROW}
    {SAMPLE_ROW}
    {SAMPLE_ROW}
  </div>
)
const MORE = <Skeleton loading label="Loading more searches">{SAMPLE_ROW}</Skeleton>

function Opened({ card }: { readonly card: PostCardData }) {
  const link = usePostLink(card.post.id)
  return <PostCard card={card} variant="compact" {...(link === undefined ? {} : { link })} />
}

function Row({ search }: { readonly search: SearchDone }) {
  return (
    <SearchRow search={search}>
      {search.opened.length === 0 ? undefined : search.opened.map((card) => <Opened key={card.post.id} card={card} />)}
    </SearchRow>
  )
}

/** The searches the user made on X, newest first, each with the posts opened from its results. */
export function SearchesView({ account }: { readonly account: AccountId }) {
  const list = usePaged(searchesPages.pages, searchesPages.page, JSON.stringify({ account }))

  if (list.failed) return <LoadProblem onRetry={list.retry}>Couldn't load your searches.</LoadProblem>
  if (list.items === undefined) return <Skeleton loading label="Loading your searches">{SAMPLE}</Skeleton>
  if (list.items.length === 0) {
    return (
      <Empty
        icon={GLASS}
        title="No searches yet"
        description="What you search for on X shows up here, with the posts you opened."
      />
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <ul className="rounded-[14px] bg-bg px-4 shadow-card sm:px-5 dark:bg-bg-2 [&>li+li]:shadow-[inset_0_1px_0_var(--color-hairline)]">
        {list.items.map((search) => <Row key={`${search.query}-${search.at.epochMilliseconds}`} search={search} />)}
      </ul>
      <ListFooter list={list} loading={MORE} problem="Couldn't load more searches." />
    </div>
  )
}
