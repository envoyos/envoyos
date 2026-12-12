import type { VideoWatched } from "@envoyos/tide-domain/activity/Activity"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import { Empty } from "@envoyos/tide-ui/empty"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { VideoWatchRow } from "@envoyos/tide-ui/tide/activity/video-watch-row"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { CirclePlayIcon } from "lucide-react"
import { ListFooter } from "../../../components/ListFooter.tsx"
import { usePostLink } from "../../../components/RouteLinks.tsx"
import { usePaged } from "../../../hooks/usePaged.ts"
import { videosPages } from "../atoms/activity.ts"

const TILE = <CirclePlayIcon />
const SAMPLE_ROW = (
  <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-3.5 py-3 sm:grid-cols-[152px_minmax(0,1fr)]">
    <span className="aspect-video rounded-[8px]" />
    <span className="flex flex-col gap-1">
      <span className="h-5 w-2/5">Someone on X</span>
      <span className="h-10 w-full">The opening words of the post the video came with</span>
      <span className="h-[18px] w-1/4">0:12 of 1:04</span>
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
const MORE = <Skeleton loading label="Loading more videos">{SAMPLE_ROW}</Skeleton>

function Row({ video }: { readonly video: VideoWatched }) {
  const link = usePostLink(video.post?.post.id)
  return <VideoWatchRow video={video} {...(link === undefined ? {} : { link })} />
}

/** The videos the user played on X, newest first, each with how far it was watched. */
export function VideosView({ account }: { readonly account: AccountId }) {
  const list = usePaged(videosPages.pages, videosPages.page, JSON.stringify({ account }))

  if (list.failed) return <LoadProblem onRetry={list.retry}>Couldn't load your videos.</LoadProblem>
  if (list.items === undefined) return <Skeleton loading label="Loading your videos">{SAMPLE}</Skeleton>
  if (list.items.length === 0) {
    return (
      <Empty
        icon={TILE}
        title="No videos watched yet"
        description="Videos you play on X show up here with how far you watched."
      />
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <ul className="rounded-[14px] bg-bg px-4 shadow-card sm:px-5 dark:bg-bg-2 [&>li+li]:shadow-[inset_0_1px_0_var(--color-hairline)]">
        {list.items.map((video) => (
          <Row key={`${video.post?.post.id ?? "none"}-${video.at.epochMilliseconds}`} video={video} />
        ))}
      </ul>
      <ListFooter list={list} loading={MORE} problem="Couldn't load more videos." />
    </div>
  )
}
