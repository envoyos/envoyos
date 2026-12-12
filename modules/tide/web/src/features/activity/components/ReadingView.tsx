import type { ReadPost } from "@envoyos/tide-domain/activity/Activity"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import { Badge } from "@envoyos/tide-ui/badge"
import { Empty } from "@envoyos/tide-ui/empty"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { PostCard } from "@envoyos/tide-ui/tide/post/post-card"
import { EyeIcon, NewspaperIcon } from "lucide-react"
import { useMemo } from "react"
import { ListFooter } from "../../../components/ListFooter.tsx"
import { usePostLink } from "../../../components/RouteLinks.tsx"
import { WindowList } from "../../../components/WindowList.tsx"
import { usePaged } from "../../../hooks/usePaged.ts"
import { SAMPLE_POST } from "../../../lib/samples.ts"
import { readingPages } from "../atoms/activity.ts"
import { readLine } from "../model/reading.ts"
import type { Dwell } from "../model/search.ts"

const EYE = <EyeIcon />
const PAPER = <NewspaperIcon />
const SAMPLE_CARD = <PostCard card={SAMPLE_POST} context="Read for 12 s" />
const SAMPLE = (
  <div className="flex flex-col gap-3">
    {SAMPLE_CARD}
    {SAMPLE_CARD}
  </div>
)
const MORE = <Skeleton loading label="Loading more">{SAMPLE_CARD}</Skeleton>

function ReadCard({ read }: { readonly read: ReadPost }) {
  const link = usePostLink(read.card.post.id)
  const context = useMemo(() => (
    <>
      <EyeIcon aria-hidden="true" />
      <span className="truncate">{readLine(read)}</span>
      {read.engaged ? null : <Badge size="sm" className="ms-1">Didn't engage</Badge>}
    </>
  ), [read])
  return <PostCard card={read.card} context={context} {...(link === undefined ? {} : { link })} />
}

const keyOf = (read: ReadPost) => read.card.post.id
const renderRead = (read: ReadPost) => <ReadCard read={read} />

/**
 * The posts that held the user, newest read first: each as X showed it, with how long and how often it was read, and
 * whether they did anything with it. `unengaged` keeps only the ones read and left alone.
 */
export function ReadingView({
  account,
  dwell,
  unengaged
}: {
  readonly account: AccountId
  readonly dwell: Dwell
  readonly unengaged: boolean
}) {
  const query = JSON.stringify({ account, minDwell: dwell * 1000 })
  const list = usePaged(readingPages.pages, readingPages.page, query)
  const shown = useMemo(
    () => unengaged ? list.items?.filter((read) => !read.engaged) : list.items,
    [list.items, unengaged]
  )

  if (list.failed) return <LoadProblem onRetry={list.retry}>Couldn't load your reading.</LoadProblem>
  if (shown === undefined) return <Skeleton loading label="Loading your reading">{SAMPLE}</Skeleton>
  if (shown.length === 0 && list.more === "done") {
    return unengaged ?
      <Empty icon={PAPER} title="You engaged with everything you read" /> :
      (
        <Empty
          icon={EYE}
          title={dwell === 2 ? "No reading history yet" : "Nothing read that long"}
          description={dwell === 2
            ? "Posts you pause on for at least two seconds appear here."
            : "Try a shorter reading time to see more posts."}
        />
      )
  }
  return (
    <div className="flex flex-col gap-3">
      <WindowList items={shown} keyOf={keyOf} gap={0} estimate={220} render={renderRead} label="Posts read" />
      <ListFooter list={list} loading={MORE} problem="Couldn't load more of your reading." />
    </div>
  )
}
