import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { PostCard as PostCardData } from "@envoyos/tide-domain/library/PostCard"
import type { PersonDetail } from "@envoyos/tide-domain/people/Person"
import { Button, buttonVariants } from "@envoyos/tide-ui/button"
import { Empty } from "@envoyos/tide-ui/empty"
import { cn } from "@envoyos/tide-ui/lib/cn"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@envoyos/tide-ui/tabs"
import { TimeChart, type TimeRange } from "@envoyos/tide-ui/tide/charts/time-chart"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { ProfileHeader } from "@envoyos/tide-ui/tide/people/profile-header"
import { Link } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { ChevronRightIcon, ExternalLinkIcon, MessageCircleIcon, UsersIcon } from "lucide-react"
import { type ReactNode, useCallback, useMemo, useState } from "react"
import { accountsAtom, scopedAccountsAtom } from "../../../atoms/accounts.ts"
import { personAtom } from "../../../atoms/people.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { AccountPicker } from "../../../components/AccountPicker.tsx"
import { DraftReplyDialog } from "../../../components/DraftReplyDialog.tsx"
import { Page } from "../../../components/layout/Page.tsx"
import { appName } from "../../../lib/identity.ts"
import { PersonPost } from "../components/PersonPost.tsx"

import { useAccountRefs } from "../../../hooks/useAccountRef.ts"

import { SAMPLE_PERSON } from "../../../lib/samples.ts"
import { personPostsAtom } from "../atoms/people.ts"
import { InteractionHistory } from "../components/InteractionHistory.tsx"
import { PersonAside } from "../components/PersonAside.tsx"
import type { PeopleSearch } from "../model/lists.ts"
import { followerPoints } from "../model/person.ts"

const GROUP = <UsersIcon />
const NO_ACCOUNTS: ReadonlyArray<Account> = []
const EMPTY_CHART = { title: "Seen once so far", line: "Revisit this profile on X to track changes." } as const
const LOADING = (
  <Skeleton loading label="Loading their profile">
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <div className="flex flex-col gap-5">
        <ProfileHeader person={SAMPLE_PERSON} heading="h2" />
        <div className="h-[300px] rounded-[14px]" />
      </div>
      <div className="h-[260px] rounded-[14px]" />
    </div>
  </Skeleton>
)

function Crumbs({ handle, search }: { readonly search: PeopleSearch; readonly handle: string }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex items-center gap-1">
        <li>
          <Link to="/people" search={search} className="rounded-[3px] hover:text-fg hover:underline focus-ring">
            People
          </Link>
        </li>
        <li aria-hidden="true">
          <ChevronRightIcon className="size-3.5" />
        </li>
        <li aria-current="page" className="truncate">@{handle}</li>
      </ol>
    </nav>
  )
}

function PersonBody({
  detail,
  search,
  accounts,
  scoped,
  timeZone,
  memory
}: {
  readonly search: PeopleSearch
  readonly detail: PersonDetail
  readonly accounts: ReadonlyArray<Account>
  readonly scoped: ReadonlyArray<Account>
  readonly timeZone: string
  readonly memory: ReactNode
}) {
  const person = detail.profile
  const crumbs = useMemo(() => <Crumbs handle={person.handle} search={search} />, [person.handle, search])
  const refs = useAccountRefs(accounts)
  const posts = useAtomValue(personPostsAtom(person.handle))
  const retryPosts = useAtomRefresh(personPostsAtom(person.handle))
  const latest = AsyncResult.isSuccess(posts) ? posts.value.items[0] : undefined
  const [replying, setReplying] = useState<PostCardData | null>(null)
  const reply = useCallback(() => setReplying(latest ?? null), [latest])
  const close = useCallback(() => setReplying(null), [])

  const standings = useMemo(
    () =>
      detail.relations.flatMap((relation) => {
        const account = refs.get(relation.accountId)
        return account === undefined ? [] : [{ account, follows: relation.follows, followedBy: relation.followedBy }]
      }),
    [detail.relations, refs]
  )
  const ranges = useMemo((): ReadonlyArray<TimeRange> => [
    { id: "All", description: `Since ${appName} first saw them`, points: followerPoints(detail.history, timeZone) }
  ], [detail.history, timeZone])
  // The account that replies first: one that follows them, or the first shown.
  const [picked, pick] = useState(search.account ?? detail.relations.find((relation) => relation.follows)?.accountId)
  const selected = scoped.find((account) => account.id === picked) ?? scoped[0]
  const preferred = selected?.id

  const actions = useMemo(() => (
    <>
      <a
        href={`https://x.com/${person.handle}`}
        target="_blank"
        rel="noreferrer"
        className={cn(buttonVariants({ variant: "outline", size: "sm", shape: "pill" }))}
      >
        <ExternalLinkIcon aria-hidden="true" />
        <span className="max-sm:sr-only">Open on X</span>
      </a>
      <Button
        size="sm"
        shape="pill"
        onClick={reply}
        disabled={latest === undefined || scoped.length === 0}
        title={latest === undefined
          ? `${appName} hasn't seen a post of theirs yet`
          : "Draft a reply to their latest captured post"}
      >
        <MessageCircleIcon aria-hidden="true" />
        Draft reply
      </Button>
    </>
  ), [latest, person.handle, reply, scoped.length])

  return (
    <div className="mx-auto w-full max-w-[1190px] flex-1 border-divider md:border-x">
      <Page title={person.name} sub={crumbs}>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
            <ProfileHeader
              person={person}
              standings={standings}
              actions={actions}
              heading="h2"
              className="[overflow-wrap:anywhere]"
            />
            {selected && (
              <AccountPicker
                accounts={scoped}
                picked={selected.id}
                onPick={pick}
                className="max-w-full flex-nowrap overflow-x-auto py-1"
              />
            )}
            <Tabs defaultValue={selected ? "history" : "posts"} className="min-w-0">
              <TabsList aria-label="Profile sections" className="w-full border-b border-divider">
                {selected && <TabsTab className="flex-1" value="history">History</TabsTab>}
                <TabsTab className="flex-1" value="posts">Posts</TabsTab>
                <TabsTab className="flex-1" value="notes">Notes</TabsTab>
              </TabsList>
              {selected && (
                <TabsPanel value="history">
                  <InteractionHistory handle={person.handle} account={selected} detail={detail} />
                </TabsPanel>
              )}
              <TabsPanel value="posts">
                {AsyncResult.isFailure(posts) ?
                  <LoadProblem onRetry={retryPosts}>Couldn't load their posts.</LoadProblem> :
                  !AsyncResult.isSuccess(posts) ?
                  <Skeleton loading label="Loading their posts">{SAMPLE_POSTS}</Skeleton> :
                  posts.value.items.length === 0 ?
                  <p className="px-0.5 text-[14px] text-fg-muted">{appName} hasn't seen a post of theirs yet.</p> :
                  (
                    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
                      {posts.value.items.map((card) => (
                        <PersonPost
                          key={card.post.id}
                          card={card}
                          account={preferred}
                        />
                      ))}
                    </div>
                  )}
              </TabsPanel>
              <TabsPanel value="notes">{memory}</TabsPanel>
            </Tabs>
          </div>
          <aside aria-label={`About @${person.handle}`} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
            <PersonAside detail={detail} refs={refs} />
            {detail.history.length > 1 && (
              <section aria-label="Followers over time" className="rounded-2xl border border-divider bg-bg-2 p-4">
                <TimeChart title="Followers" ranges={ranges} empty={EMPTY_CHART} height={160} />
              </section>
            )}
          </aside>
        </div>
        <DraftReplyDialog target={replying} accounts={scoped} preferred={preferred} onClose={close} />
      </Page>
    </div>
  )
}

const SAMPLE_POST_CARD = <div className="h-[140px] rounded-[10px]" />
const SAMPLE_POSTS = (
  <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
    {SAMPLE_POST_CARD}
    {SAMPLE_POST_CARD}
  </div>
)

/**
 * A person: their profile, followers over time, everything that passed between them and the user's accounts, their
 * recent posts, and beside it how they stand with each account, their memory, and what X says about the account.
 * "Draft reply" drafts a reply for Home.
 */
export function PersonScreen(
  { handle, memory, search }: {
    readonly search: PeopleSearch
    readonly handle: string
    /** Their memory, editable: the route passes it, since features never import each other. */
    readonly memory?: ReactNode
  }
) {
  const detail = useAtomValue(personAtom(handle))
  const accounts = useAtomValue(accountsAtom)
  const scoped = useAtomValue(scopedAccountsAtom)
  const settings = useAtomValue(settingsAtom)
  const retry = useAtomRefresh(personAtom(handle))
  const crumbs = useMemo(() => <Crumbs handle={handle} search={search} />, [handle, search])

  const back = useMemo(() => (
    <Link to="/people" search={search} className={buttonVariants({ variant: "secondary" })}>
      Back to people
    </Link>
  ), [search])

  if (AsyncResult.isFailure(detail)) {
    const missing = detail.cause.reasons.some((reason) =>
      reason._tag === "Fail" && (reason.error as { readonly _tag?: string })._tag === "NotFound"
    )
    return (
      <Page title="Person" sub={crumbs}>
        {missing ?
          (
            <Empty
              icon={GROUP}
              title={`${appName} hasn't met @${handle}`}
              description="People show up once one of your accounts sees them on X."
              actions={back}
            />
          ) :
          <LoadProblem onRetry={retry}>Couldn't load this person.</LoadProblem>}
      </Page>
    )
  }
  if (!AsyncResult.isSuccess(detail)) {
    return (
      <Page title={`@${handle}`} sub={crumbs}>
        {LOADING}
      </Page>
    )
  }
  return (
    <PersonBody
      key={handle}
      search={search}
      detail={detail.value}
      accounts={AsyncResult.isSuccess(accounts) ? accounts.value : NO_ACCOUNTS}
      scoped={AsyncResult.isSuccess(scoped) ? scoped.value : NO_ACCOUNTS}
      timeZone={AsyncResult.isSuccess(settings) ? settings.value.timeZone : "UTC"}
      memory={memory}
    />
  )
}
