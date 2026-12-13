import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import { usePreference } from "@envoyos/react/Preferences"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { AccountId, SuggestionId } from "@envoyos/tide-domain/Ids"
import { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@envoyos/tide-ui/collapsible"
import { Empty } from "@envoyos/tide-ui/empty"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { SortMenu } from "@envoyos/tide-ui/sort-menu"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { SuggestionRow } from "@envoyos/tide-ui/tide/suggestions/suggestion-row"
import * as DateTime from "effect/DateTime"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { WavesIcon } from "lucide-react"
import { useCallback, useMemo, useState } from "react"
import { scopedAccountsAtom } from "../../../atoms/accounts.ts"
import { targetsReadAtom } from "../../../atoms/posts.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { scopedOpenSuggestionsAtom } from "../../../atoms/suggestions.ts"
import { Page } from "../../../components/layout/Page.tsx"
import { useNow } from "../../../hooks/useNow.ts"
import { SAMPLE_POST } from "../../../lib/samples.ts"
import { HomeKeysHint } from "../components/HomeKeysHint.tsx"
import { HomeList } from "../components/HomeList.tsx"
import { HomeMatches } from "../components/HomeMatches.tsx"
import { HomeTabs } from "../components/HomeTabs.tsx"
import { LearnedNotice } from "../components/LearnedNotice.tsx"
import { NewSuggestionsPill } from "../components/NewSuggestionsPill.tsx"
import { RecentlyClosed } from "../components/RecentlyClosed.tsx"
import { useArrivals } from "../hooks/useArrivals.ts"
import { countsByTab, HOME_ORDERS, type HomeOrder, type HomeTab, inTab, isLive, isUnsure } from "../model/home.ts"
import type { HomeSearch } from "../model/search.ts"

// The shape the skeleton is measured from while Suggestions loads: a reply and a post.
const SAMPLE_ACCOUNT = {
  id: AccountId.make("account_01jf8zq3m27ab8c4d5e6f7g8h1"),
  handle: "account",
  colour: "#8a8a8a",
  avatarUrl: null
}
const SAMPLE_TEXT = "A draft as the agent wrote it, long enough to wrap onto a second line of the row."
const sample = (kind: "reply" | "post") =>
  new Suggestion({
    id: SuggestionId.make("suggestion_01jf8zq3m27ab8c4d5e6f7g8h1"),
    accountId: SAMPLE_ACCOUNT.id,
    kind,
    status: "proposed",
    draft: kind === "reply" ? { kind, angle: SAMPLE_TEXT } : { kind, text: SAMPLE_TEXT },
    yourDraft: null,
    why: "Why it is worth posting, in a line.",
    priority: "today",
    targetPostId: null,
    targetAuthorId: null,
    suggestedAt: null,
    scheduledAt: null,
    expiresAt: DateTime.makeUnsafe(0),
    postedPostId: null,
    postedAt: null,
    match: null,
    outcome: null,
    origin: { kind: "server", reason: "sample" },
    lastNote: null,
    createdAt: DateTime.makeUnsafe(0),
    updatedAt: DateTime.makeUnsafe(0)
  })
const SAMPLE = { reply: sample("reply"), post: sample("post") }
const NO_ACTIONS = {}
const NO_ACCOUNTS_ICON = <WavesIcon />
const renderSample = (shapes: typeof SAMPLE) => (
  <div className="-mx-4 flex flex-col">
    <SuggestionRow suggestion={shapes.reply} account={SAMPLE_ACCOUNT} target={SAMPLE_POST} actions={NO_ACTIONS} />
    <SuggestionRow suggestion={shapes.reply} account={SAMPLE_ACCOUNT} target={SAMPLE_POST} actions={NO_ACTIONS} />
    <SuggestionRow suggestion={shapes.post} account={SAMPLE_ACCOUNT} target={null} actions={NO_ACTIONS} />
  </div>
)

export interface SuggestionsScreenProps {
  readonly search: HomeSearch
  readonly onSearch: (search: HomeSearch) => void
}

export function SuggestionsScreen({ search, onSearch }: SuggestionsScreenProps) {
  const accounts = useAtomValue(scopedAccountsAtom)
  const settings = useAtomValue(settingsAtom)
  const open = useAtomValue(scopedOpenSuggestionsAtom)
  const retryAccounts = useAtomRefresh(scopedAccountsAtom)
  const retrySettings = useAtomRefresh(settingsAtom)
  const retryOpen = useAtomRefresh(scopedOpenSuggestionsAtom)
  const now = useNow(30_000)

  const live = useMemo(
    () => AsyncResult.isSuccess(open) ? open.value.filter((entry) => isLive(entry, now)) : undefined,
    [now, open]
  )
  const scope = AsyncResult.isSuccess(accounts) ? accounts.value.map((account) => account.id).join(",") : ""
  // What arrives while Suggestions is open waits behind the pill, so nothing moves under the reader.
  const { shown, arrivals, reveal } = useArrivals(live, scope)
  const targets = shown === undefined ?
    "" :
    shown.flatMap((entry) => entry.targetPostId === null ? [] : [entry.targetPostId]).join(",")
  const targetsRead = useAtomValue(targetsReadAtom(targets))
  // A restored row may need its post again. Never unmount its siblings to wait for it.
  const [loadedScope, setLoadedScope] = useState<string | null>(null)
  if (shown !== undefined && targetsRead && loadedScope !== scope) setLoadedScope(scope)
  const byId = useMemo(
    () => new Map<string, Account>(AsyncResult.isSuccess(accounts) ? accounts.value.map((a) => [a.id, a]) : []),
    [accounts]
  )

  const tab: HomeTab = search.show ?? "all"
  const [savedOrder, rememberOrder] = usePreference("suggestions.order", "priority")
  const order = search.order ?? (savedOrder === "newest" || savedOrder === "oldest" ? savedOrder : "priority")
  const setTab = useCallback(
    (next: HomeTab) =>
      onSearch({ ...(next === "all" ? {} : { show: next }), ...(order === "priority" ? {} : { order }) }),
    [onSearch, order]
  )
  const setOrder = useCallback(
    (next: HomeOrder) => {
      rememberOrder(next)
      onSearch({ ...(tab === "all" ? {} : { show: tab }), ...(next === "priority" ? {} : { order: next }) })
    },
    [onSearch, tab, rememberOrder]
  )
  const actions = useMemo(() => (
    <>
      <SortMenu
        className="size-8 p-0 [&>span]:sr-only"
        orders={HOME_ORDERS}
        value={order}
        onValueChange={setOrder}
        label="Sort suggestions"
      />
      <HomeKeysHint />
    </>
  ), [order, setOrder])
  const counts = useMemo(() => shown === undefined ? undefined : countsByTab(shown), [shown])
  const unsure = useMemo(() => shown?.filter(isUnsure) ?? [], [shown])

  if (AsyncResult.isFailure(accounts) || AsyncResult.isFailure(settings) || AsyncResult.isFailure(open)) {
    const retry = AsyncResult.isFailure(accounts) ?
      retryAccounts :
      AsyncResult.isFailure(settings) ?
      retrySettings :
      retryOpen
    return (
      <Page title="Suggestions" width="column">
        <LoadProblem onRetry={retry}>Couldn't load what's waiting.</LoadProblem>
      </Page>
    )
  }
  if (AsyncResult.isSuccess(accounts) && accounts.value.length === 0) {
    return (
      <Page title="Suggestions" width="column">
        <Empty
          icon={NO_ACCOUNTS_ICON}
          title="No X accounts yet"
          description="Open X with the tide extension to add an account."
        />
      </Page>
    )
  }
  // The posts the replies answer load with the list, so no row grows under the reader when its post lands.
  if (
    !AsyncResult.isSuccess(accounts) || !AsyncResult.isSuccess(settings) || shown === undefined ||
    (loadedScope !== scope && !targetsRead)
  ) {
    return (
      <Page title="Suggestions" width="column">
        <div className="flex flex-col">
          <HomeTabs actions={actions} tab={tab} counts={undefined} onTab={setTab} />
          <Skeleton data={undefined} sample={SAMPLE} label="Loading what's waiting">{renderSample}</Skeleton>
        </div>
      </Page>
    )
  }
  const { timeZone } = settings.value
  return (
    <Page title="Suggestions" width="column">
      <section aria-label="Suggestions" className="flex flex-col">
        <HomeTabs actions={actions} tab={tab} counts={counts} onTab={setTab} />
        <NewSuggestionsPill arrivals={arrivals} accounts={accounts.value} onReveal={reveal} />
        <HomeList
          key={tab}
          accounts={byId}
          suggestions={inTab(shown, tab)}
          tab={tab}
          othersWaiting={(counts?.all ?? 0) + (counts?.kept ?? 0) > 0}
          order={order}
          timeZone={timeZone}
          onShowAll={setTab}
        />
      </section>
      {tab === "all" && unsure.length > 0 ?
        (
          <Collapsible className="flex flex-col">
            <CollapsibleTrigger className="h-11 self-start text-[14px]">
              Review post matches
              <span className="font-normal text-fg-subtle tabular">{unsure.length}</span>
            </CollapsibleTrigger>
            <CollapsiblePanel>
              <HomeMatches unsure={unsure} accounts={byId} timeZone={timeZone} />
            </CollapsiblePanel>
          </Collapsible>
        ) :
        null}
      <LearnedNotice />
      <RecentlyClosed accounts={byId} timeZone={timeZone} now={now} />
    </Page>
  )
}
