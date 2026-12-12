import { Empty } from "@envoyos/ui/empty"
import { Skeleton, SkeletonProvider } from "@envoyos/ui/skeleton"
import { LinkIcon } from "lucide-react"
import { OpenedLink, SearchDone, VideoWatched } from "../../examples/domain/activity/Activity.ts"
import { ActivityRow } from "../../examples/tide/activity/activity-row.tsx"
import { LinkGroup } from "../../examples/tide/activity/link-group.tsx"
import { SearchRow } from "../../examples/tide/activity/search-row.tsx"
import { SessionBlock } from "../../examples/tide/activity/session-block.tsx"
import { VideoWatchRow } from "../../examples/tide/activity/video-watch-row.tsx"
import { LoadProblem } from "../../examples/tide/load-problem.tsx"
import { PostCard } from "../../examples/tide/post/post-card.tsx"

import { Preview, Section } from "../../docs/kit.tsx"
import { ACTIVITY, SESSION } from "../../docs/samples/tide.ts"
import { ago, hours, LINK_POST, minutes, NOW, REPLY_POST, TEXT_POST, VIDEO_POST } from "../../docs/samples/x.ts"
import { DemoBar, retry, useDemoState } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Activity views",
  group: "Activity",
  order: 2,
  lead: "The Activity screen's pieces: a session with its rows, videos watched, searches made and links opened.",
  uses: ["skullet", "date-fns", "motion"]
}

const CHAIN = <LinkIcon />
const NOW_DATE = new Date(NOW)
const ROWS = ACTIVITY.map((item) => <ActivityRow key={`${item.kind}-${item.at.epochMilliseconds}`} item={item} />)

const VIDEOS = [
  new VideoWatched({ post: VIDEO_POST, at: ago(minutes(12)), plays: 1, furthestS: 21, durationS: 64, ended: false }),
  new VideoWatched({ post: VIDEO_POST, at: ago(hours(30)), plays: 3, furthestS: 64, durationS: 64, ended: true })
]
const SEARCHES = [
  new SearchDone({ query: "effect schema", product: "Top", at: ago(minutes(20)), opened: [TEXT_POST] }),
  new SearchDone({ query: "from:lena_ships", product: "Latest", at: ago(hours(26)), opened: [] })
]
const LINKS = [
  new OpenedLink({
    href: LINK_POST.post.card?.url ?? "https://example.com",
    at: ago(minutes(24)),
    post: LINK_POST,
    linkCard: LINK_POST.post.card
  }),
  new OpenedLink({
    href: "https://example.com/notes/typed-errors",
    at: ago(hours(5)),
    post: REPLY_POST,
    linkCard: null
  })
]
const OPENED = <PostCard card={TEXT_POST} variant="compact" />

function Session() {
  const [state, control] = useDemoState(["ready", "loading", "error"])
  return (
    <div className="flex w-full max-w-[640px] flex-col gap-3">
      <DemoBar>{control}</DemoBar>
      {state === "error" ?
        <LoadProblem onRetry={retry}>Couldn't load your activity.</LoadProblem> :
        (
          <Skeleton loading={state === "loading"} label="Loading activity">
            <SessionBlock session={SESSION}>{ROWS}</SessionBlock>
          </Skeleton>
        )}
    </div>
  )
}

function Links() {
  const [state, control] = useDemoState(["ready", "empty"])
  return (
    <div className="flex w-full max-w-[640px] flex-col gap-3">
      <DemoBar>{control}</DemoBar>
      {state === "empty" ?
        <Empty icon={CHAIN} title="No links opened yet" /> :
        <LinkGroup domain="example.com" links={LINKS} now={NOW_DATE} />}
    </div>
  )
}

export default function ActivityViewsPage() {
  return (
    <SkeletonProvider>
      <Section
        title="Session block"
        lead="A browsing session over its rows: when and how long, how it went, and a bar of reads against what was engaged with."
      >
        <Preview stage="beige" height="xl">
          <Session />
        </Preview>
      </Section>

      <Section title="Video watched" lead="The poster with how far it was played along its bottom edge.">
        <Preview stage="beige">
          <ul className="w-full max-w-[640px] rounded-[14px] bg-bg px-5 shadow-card dark:bg-bg-2 [&>li+li]:shadow-[inset_0_1px_0_var(--color-hairline)]">
            {VIDEOS.map((video) => <VideoWatchRow key={video.at.epochMilliseconds} video={video} />)}
          </ul>
        </Preview>
      </Section>

      <Section title="Search" lead="A search made on X, a way to run it again, and the posts opened from it.">
        <Preview stage="beige">
          <ul className="w-full max-w-[640px] rounded-[14px] bg-bg px-5 shadow-card dark:bg-bg-2 [&>li+li]:shadow-[inset_0_1px_0_var(--color-hairline)]">
            <SearchRow search={SEARCHES[0]!}>{OPENED}</SearchRow>
            <SearchRow search={SEARCHES[1]!} />
          </ul>
        </Preview>
      </Section>

      <Section title="Links by site" lead="Links opened from posts, as an automatic reading list grouped by site.">
        <Preview stage="beige" height="lg">
          <Links />
        </Preview>
      </Section>
    </SkeletonProvider>
  )
}
