import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { XPostId } from "@envoyos/tide-domain/Ids"
import type { PostCard as PostCardData, PostDetail } from "@envoyos/tide-domain/library/PostCard"
import { Button, buttonVariants } from "@envoyos/tide-ui/button"
import { Empty } from "@envoyos/tide-ui/empty"
import { cn } from "@envoyos/tide-ui/lib/cn"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import type { AccountRef } from "@envoyos/tide-ui/tide/account-avatar"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { postUrl } from "@envoyos/tide-ui/tide/post/post-byline"
import { PostCard } from "@envoyos/tide-ui/tide/post/post-card"
import { PostThread } from "@envoyos/tide-ui/tide/post/post-thread"
import { Link } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { ChevronRightIcon, ExternalLinkIcon, MessageCircleIcon, SearchIcon } from "lucide-react"
import { type ReactNode, useCallback, useId, useMemo, useState } from "react"
import { accountsAtom } from "../../../atoms/accounts.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { DraftReplyDialog } from "../../../components/DraftReplyDialog.tsx"
import { Page } from "../../../components/layout/Page.tsx"
import { PostLink } from "../../../components/RouteLinks.tsx"
import { useAccountRefs } from "../../../hooks/useAccountRef.ts"
import { useAskAbout } from "../../../hooks/useAskAbout.ts"
import { appName } from "../../../lib/identity.ts"
import { SAMPLE_POST } from "../../../lib/samples.ts"
import { postAtom, threadAtom } from "../atoms/library.ts"
import { MoreLikeThis } from "../components/MoreLikeThis.tsx"
import { PostAside } from "../components/PostAside.tsx"
import { PostMetricsChart } from "../components/PostMetricsChart.tsx"

const GLASS = <SearchIcon />
const NO_ACCOUNTS: ReadonlyArray<Account> = []
const BACK = <Link to="/library" className={buttonVariants({ variant: "secondary" })}>Back to the library</Link>
const LOADING = (
  <Skeleton loading label="Loading the post">
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex flex-col gap-5">
        <PostCard card={SAMPLE_POST} />
        <div className="h-[300px] rounded-[14px]" />
      </div>
      <div className="h-[260px] rounded-[14px]" />
    </div>
  </Skeleton>
)

function Crumbs({ author }: { readonly author: string | null }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex items-center gap-1">
        <li>
          <Link to="/library" className="rounded-[3px] hover:text-fg hover:underline focus-ring">Library</Link>
        </li>
        <li aria-hidden="true">
          <ChevronRightIcon className="size-3.5" />
        </li>
        <li aria-current="page" className="truncate">{author === null ? "A post" : `@${author}`}</li>
      </ol>
    </nav>
  )
}

const NO_AUTHOR = <Crumbs author={null} />

function Section({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="px-0.5 text-[17px] leading-6 font-semibold tracking-[-0.01em] text-fg">{title}</h2>
      {children}
    </section>
  )
}

function Conversation({ id, refsByX }: { readonly id: XPostId; readonly refsByX: ReadonlyMap<string, AccountRef> }) {
  const thread = useAtomValue(threadAtom(id))
  const retry = useAtomRefresh(threadAtom(id))
  const linkOf = useCallback(
    (card: PostCardData) => <PostLink postId={card.post.id} />,
    []
  )
  if (AsyncResult.isFailure(thread)) {
    return (
      <Section title="Conversation">
        <LoadProblem onRetry={retry}>Couldn't load the conversation.</LoadProblem>
      </Section>
    )
  }
  if (!AsyncResult.isSuccess(thread) || thread.value.posts.length < 2) return null
  return (
    <Section title="Conversation">
      <div className="rounded-[14px] bg-bg p-1.5 shadow-card dark:bg-bg-2">
        <PostThread posts={thread.value.posts} accounts={refsByX} currentId={id} linkOf={linkOf} />
      </div>
    </Section>
  )
}

function PostBody({
  detail,
  accounts,
  timeZone,
  memory
}: {
  readonly detail: PostDetail
  readonly accounts: ReadonlyArray<Account>
  readonly timeZone: string
  readonly memory: ReactNode
}) {
  const refs = useAccountRefs(accounts)
  const refsByX = useMemo(
    () =>
      new Map(
        accounts.flatMap((account) => {
          const ref = refs.get(account.id)
          return account.xUserId === null || ref === undefined ? [] : [[account.xUserId as string, ref] as const]
        })
      ),
    [accounts, refs]
  )
  const seenBy = useMemo(
    () => [...new Set(detail.sightings.map((sighting) => sighting.accountId))].flatMap((id) => refs.get(id) ?? []),
    [detail.sightings, refs]
  )
  const [replying, setReplying] = useState<PostCardData | null>(null)
  const reply = useCallback(() => setReplying(detail.card), [detail.card])
  const ask = useAskAbout(detail.card.post.id)
  const close = useCallback(() => setReplying(null), [])
  const author = detail.card.author?.handle ?? null
  const crumbs = useMemo(() => <Crumbs author={author} />, [author])

  const actions = useMemo(() => (
    <>
      <a
        href={postUrl(detail.card.post, detail.card.author)}
        target="_blank"
        rel="noreferrer"
        aria-label="Open on X"
        className={cn(buttonVariants({ variant: "outline", size: "sm" }), "max-sm:size-9 max-sm:px-0")}
      >
        <ExternalLinkIcon aria-hidden="true" />
        <span className="max-sm:hidden">Open on X</span>
      </a>
      <Button size="sm" onClick={reply} disabled={accounts.length === 0}>
        <MessageCircleIcon aria-hidden="true" />
        Draft a reply
      </Button>
    </>
  ), [accounts.length, detail.card, reply])

  return (
    <Page title="Post" sub={crumbs} actions={actions}>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-5">
          <PostCard
            card={detail.card}
            seenBy={seenBy}
            onAsk={ask}
            className="w-full"
          />
          <section aria-label="Counts over time" className="rounded-[14px] bg-bg p-4 shadow-card sm:p-5 dark:bg-bg-2">
            <PostMetricsChart snapshots={detail.metrics} timeZone={timeZone} />
          </section>
          <Conversation id={detail.card.post.id} refsByX={refsByX} />
        </div>
        <aside
          aria-label="About this post"
          className="flex flex-col gap-4 sm:grid sm:grid-cols-2 xl:grid-cols-1 min-w-0"
        >
          <MoreLikeThis postId={detail.card.post.id} text={detail.card.post.text} />
          {memory === undefined || memory === null ?
            null :
            <div className="rounded-[14px] bg-bg p-4 shadow-card dark:bg-bg-2">{memory}</div>}
          <PostAside detail={detail} refs={refs} />
        </aside>
      </div>
      <DraftReplyDialog
        target={replying}
        accounts={accounts}
        preferred={detail.sightings[0]?.accountId}
        onClose={close}
      />
    </Page>
  )
}

/** The page of a post the library doesn't hold: someone else's, unseen, or a link that was mistyped. */
export function PostMissing() {
  return (
    <Page title="Post" sub={NO_AUTHOR}>
      <Empty
        icon={GLASS}
        title="This post isn't in your library"
        description={`${appName} hasn't seen it on any of your accounts yet.`}
        actions={BACK}
      />
    </Page>
  )
}

/**
 * A post in the library: the post as X showed it, its counts over time, the conversation with the user's accounts
 * marked, and beside it "More like this", the post's memory, how fast it grows, where each account saw it and what
 * each did. "Draft a reply" saves a reply for Home.
 */
function PostContent({ id, memory }: {
  readonly id: XPostId
  /** The post's memory, editable: the route passes it, since features never import each other. */
  readonly memory?: ReactNode
}) {
  const detail = useAtomValue(postAtom(id))
  const accounts = useAtomValue(accountsAtom)
  const settings = useAtomValue(settingsAtom)
  const retry = useAtomRefresh(postAtom(id))

  if (AsyncResult.isFailure(detail)) {
    const missing = detail.cause.reasons.some((reason) =>
      reason._tag === "Fail" && (reason.error as { readonly _tag?: string })._tag === "NotFound"
    )
    return missing ?
      <PostMissing /> :
      (
        <Page title="Post" sub={NO_AUTHOR}>
          <LoadProblem onRetry={retry}>Couldn't load this post.</LoadProblem>
        </Page>
      )
  }
  if (!AsyncResult.isSuccess(detail)) {
    return (
      <Page title="Post" sub={NO_AUTHOR}>
        {LOADING}
      </Page>
    )
  }
  return (
    <PostBody
      detail={detail.value}
      accounts={AsyncResult.isSuccess(accounts) ? accounts.value : NO_ACCOUNTS}
      timeZone={AsyncResult.isSuccess(settings) ? settings.value.timeZone : "UTC"}
      memory={memory}
    />
  )
}

export function PostScreen(props: Parameters<typeof PostContent>[0]) {
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1120px] flex-1 border-divider md:border-x">
      <PostContent {...props} />
    </div>
  )
}
