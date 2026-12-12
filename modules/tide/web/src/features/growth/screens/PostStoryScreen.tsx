import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { NotFound } from "@envoyos/tide-domain/Errors"
import type { XPostId } from "@envoyos/tide-domain/Ids"
import type { PostCard as PostCardData } from "@envoyos/tide-domain/library/PostCard"
import { PostStory } from "@envoyos/tide-domain/results/Results"
import { Button, buttonVariants } from "@envoyos/tide-ui/button"
import { Empty } from "@envoyos/tide-ui/empty"
import { cn } from "@envoyos/tide-ui/lib/cn"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { PostCard } from "@envoyos/tide-ui/tide/post/post-card"
import { Link } from "@tanstack/react-router"
import * as Cause from "effect/Cause"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { ArrowLeftIcon, RecycleIcon, SearchIcon } from "lucide-react"
import { type ReactNode, useCallback } from "react"
import { accountsAtom } from "../../../atoms/accounts.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { useAskAbout } from "../../../hooks/useAskAbout.ts"
import { SAMPLE_POST } from "../../../lib/samples.ts"
import { patternsAtom, postedSuggestionsAtom, postStoryAtom } from "../atoms/results.ts"
import { CheckpointsCard } from "../components/CheckpointsCard.tsx"
import { DraftCard } from "../components/DraftCard.tsx"
import { EngagersCard } from "../components/EngagersCard.tsx"
import { PostTagsCard } from "../components/PostTagsCard.tsx"
import { StoryChart } from "../components/StoryChart.tsx"
import { openingOf } from "../model/followers.ts"

const LOOKING = <SearchIcon />
const CARD = "flex min-w-0 flex-col gap-4 rounded-[14px] bg-bg p-5 shadow-card dark:bg-bg-2"

const BACK = (
  <Link
    to="/growth/posts"
    className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ms-2 w-fit text-fg-muted")}
  >
    <ArrowLeftIcon aria-hidden="true" />
    Posts
  </Link>
)

// The shape the post's skeleton is measured from.
const SAMPLE = new PostStory({ card: SAMPLE_POST, analytics: [], metrics: [], engagers: [] })

// Another user's post, or one that isn't the user's own: the server answers `NotFound` for both.
const isNotFound = (result: AsyncResult.Failure<unknown, unknown>) => Cause.squash(result.cause) instanceof NotFound

/**
 * One of the user's posts, in full: its figures over time with ranges, its checkpoints against the account's median,
 * the draft it came from beside what went out, the post itself and the people who engaged. `memory`, what tide
 * remembers about the post, sits under the post; `onRepurpose`, given, puts Repurpose in the header.
 */
export function PostStoryScreen({ postId, memory, onRepurpose }: {
  readonly postId: XPostId
  readonly memory?: ReactNode
  /** Opens Ask on the post to turn it into something else, for the account that posted it. */
  readonly onRepurpose?: (account: Account) => void
}) {
  const story = useAtomValue(postStoryAtom(postId))
  const accounts = useAtomValue(accountsAtom)
  const settings = useAtomValue(settingsAtom)
  const retry = useAtomRefresh(postStoryAtom(postId))

  if (AsyncResult.isFailure(story)) {
    return (
      <>
        {BACK}
        {isNotFound(story) ?
          (
            <Empty
              icon={LOOKING}
              title="This post isn't one of yours"
              description="Growth covers the posts your accounts made."
            />
          ) :
          <LoadProblem onRetry={retry}>Couldn't load this post's results.</LoadProblem>}
      </>
    )
  }

  const data = AsyncResult.isSuccess(story) && AsyncResult.isSuccess(accounts) && AsyncResult.isSuccess(settings) ?
    story.value :
    undefined
  const account = data === undefined || !AsyncResult.isSuccess(accounts) ?
    undefined :
    accounts.value.find((entry) => entry.xUserId === data.card.post.authorId)
  const timeZone = AsyncResult.isSuccess(settings) ? settings.value.timeZone : "UTC"

  return (
    <>
      <div className="flex min-w-0 flex-col gap-1">
        {BACK}
        <div className="flex min-w-0 items-center justify-between gap-3">
          <h2 className="truncate text-[20px] leading-7 font-semibold tracking-[-0.02em] text-fg">
            {data === undefined ? "Post results" : openingOf(data.card.post.text, 40)}
          </h2>
          {onRepurpose === undefined || account === undefined ?
            null :
            <RepurposeButton account={account} onRepurpose={onRepurpose} />}
        </div>
      </div>
      <Story story={data} account={account} timeZone={timeZone} memory={memory} />
    </>
  )
}

function RepurposeButton({ account, onRepurpose }: {
  readonly account: Account
  readonly onRepurpose: (account: Account) => void
}) {
  const press = useCallback(() => onRepurpose(account), [account, onRepurpose])
  return (
    <Button variant="secondary" size="sm" onClick={press}>
      <RecycleIcon aria-hidden="true" />
      Repurpose
    </Button>
  )
}

function AskablePost({ card }: { readonly card: PostCardData }) {
  const ask = useAskAbout(card.post.id)
  return <PostCard card={card} onAsk={ask} />
}

function Story({
  story,
  account,
  timeZone,
  memory
}: {
  readonly story: PostStory | undefined
  readonly account: Account | undefined
  readonly timeZone: string
  readonly memory: ReactNode
}) {
  const renderChart = useCallback(
    (shown: PostStory) => (
      <StoryChart
        analytics={shown.analytics}
        postedAt={shown.card.post.createdAt.epochMilliseconds}
        timeZone={timeZone}
      />
    ),
    [timeZone]
  )
  const renderPost = useCallback((shown: PostStory) => <AskablePost card={shown.card} />, [])

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <div className="flex min-w-0 flex-col gap-5">
        <section aria-label="Figures over time" className={CARD}>
          <Skeleton data={story} sample={SAMPLE} label="Loading the post's figures">{renderChart}</Skeleton>
        </section>
        {account === undefined || story === undefined ?
          null :
          <AccountParts story={story} account={account} />}
      </div>
      <div className="flex min-w-0 flex-col gap-5">
        <Skeleton data={story} sample={SAMPLE} label="Loading the post">{renderPost}</Skeleton>
        {memory}
        <EngagersCard story={story} />
      </div>
    </div>
  )
}

/** What the post's account adds: its median for the checkpoints, and the suggestion the post came from. */
function AccountParts({ story, account }: { readonly story: PostStory; readonly account: Account }) {
  const patterns = useAtomValue(patternsAtom(account.id))
  const posted = useAtomValue(postedSuggestionsAtom(account.id))
  const median = AsyncResult.isSuccess(patterns) ? patterns.value.overall.medianImpressions : null
  const source = AsyncResult.isSuccess(posted) ?
    posted.value.items.find((suggestion) => suggestion.postedPostId === story.card.post.id) ?? null :
    undefined
  return (
    <>
      <CheckpointsCard story={story} median={median} />
      <PostTagsCard postId={story.card.post.id} tags={story.tags} />
      {source === null || source === undefined ? null : <DraftCard suggestion={source} posted={story.card} />}
    </>
  )
}
