import { TZDate } from "@date-fns/tz"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { textOf } from "@envoyos/tide-domain/suggestions/Draft"
import { effectiveDraft } from "@envoyos/tide-domain/suggestions/Lifecycle"
import { Sparkline } from "@envoyos/tide-ui/chart"
import { Empty } from "@envoyos/tide-ui/empty"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { AccountAvatar } from "@envoyos/tide-ui/tide/account-avatar"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { Link } from "@tanstack/react-router"
import { format, isSameDay } from "date-fns"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { CalendarDaysIcon, ChevronRightIcon, InboxIcon, MessageCircleIcon, UsersIcon } from "lucide-react"
import { useMemo } from "react"
import { accountOverviewsAtom, accountsAtom, scopedAccountsAtom } from "../../../atoms/accounts.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { scopedOpenSuggestionsAtom } from "../../../atoms/suggestions.ts"
import { scopedWaitingAtom, waitingKey } from "../../../atoms/waiting.ts"
import { Page } from "../../../components/layout/Page.tsx"
import { useAccountRefs } from "../../../hooks/useAccountRef.ts"
import { useNow } from "../../../hooks/useNow.ts"
import { SAMPLE_ACCOUNTS } from "../../../lib/samples.ts"
import { Conversation } from "../components/Conversation.tsx"
import { inTab, isLive } from "../model/home.ts"

const users = <UsersIcon />
const loadingDate = (
  <Skeleton loading>
    <span>Wednesday, September 16</span>
  </Skeleton>
)
const loadingConversations = (
  <Skeleton loading label="Loading conversations">
    <div>
      {[1, 2, 3, 4].map((key) => (
        <div key={key} className="grid gap-1 py-3">
          <div className="flex items-center gap-2">
            <span className="size-9 rounded-full bg-bg-3" />Display name @account
          </div>
          <div className="ml-[46px] grid gap-1 text-[15px] leading-[21px]">
            <p>Which permissions did you set for the first payment?</p>
            <div className="flex h-8 items-center justify-between text-[13px]">
              <span>@account</span>
              <span>Ask about this post</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  </Skeleton>
)
const loadingSchedule = (
  <Skeleton loading label="Loading upcoming posts">
    <div>
      <p className="pb-1 pt-4 text-sm">Wednesday, Sep 16</p>
      {[1, 2, 3, 4].map((key) => (
        <div key={key} className="flex gap-3 py-4 text-sm">
          <span>12:30</span>
          <div className="grid gap-1.5">
            <span className="leading-7">@account</span>
            <p className="line-clamp-3 text-[15px] leading-[21px]">
              A closer look at the permissions we set when an agent needs to pay a new recipient for the first time.
            </p>
          </div>
        </div>
      ))}
    </div>
  </Skeleton>
)
const link =
  "inline-flex min-h-10 items-center gap-1 rounded-sm text-sm font-medium text-accent-700 hover:underline focus-ring"
const number = new Intl.NumberFormat("en")
const signed = new Intl.NumberFormat("en", { signDisplay: "exceptZero" })

export function HomeScreen() {
  const accounts = useAtomValue(scopedAccountsAtom)
  const settings = useAtomValue(settingsAtom)
  const retryAccounts = useAtomRefresh(accountsAtom)
  const retrySettings = useAtomRefresh(settingsAtom)
  const now = useNow(30_000)
  const date = AsyncResult.isSuccess(settings) ? new TZDate(now, settings.value.timeZone) : undefined
  return (
    <Page
      title="Home"
      sub={date ? format(date, "EEEE, MMMM d") : loadingDate}
    >
      {AsyncResult.isFailure(accounts) || AsyncResult.isFailure(settings) ?
        (
          <LoadProblem onRetry={AsyncResult.isFailure(accounts) ? retryAccounts : retrySettings}>
            Couldn't load Home.
          </LoadProblem>
        ) :
        !AsyncResult.isSuccess(accounts) || !date ?
        (
          <Overview
            date={date ?? new TZDate(now, "UTC")}
            accounts={AsyncResult.isSuccess(accounts) ? accounts.value : SAMPLE_ACCOUNTS}
            pending
          />
        ) :
        accounts.value.length === 0 ?
        (
          <Empty
            icon={users}
            title="No X accounts yet"
            description="Open X with the tide extension connected to add your first account."
          />
        ) :
        <Overview date={date} accounts={accounts.value} />}
    </Page>
  )
}

function Overview(
  { date, accounts, pending = false }: {
    readonly pending?: boolean
    readonly date: TZDate
    readonly accounts: ReadonlyArray<Account>
  }
) {
  const refs = useAccountRefs(accounts)
  const profiles = useAtomValue(accountOverviewsAtom)
  const waiting = useAtomValue(scopedWaitingAtom)
  const open = useAtomValue(scopedOpenSuggestionsAtom)
  const retryProfiles = useAtomRefresh(accountOverviewsAtom)
  const retryWaiting = useAtomRefresh(scopedWaitingAtom)
  const retryOpen = useAtomRefresh(scopedOpenSuggestionsAtom)
  const now = date.getTime()
  const review = AsyncResult.isSuccess(open) ? inTab(open.value, "all").filter((item) => isLive(item, now)) : undefined
  const rows = useMemo(() =>
    accounts.map((account) => {
      const overview = AsyncResult.isSuccess(profiles)
        ? profiles.value.find((each) => each.account.id === account.id)
        : undefined
      return {
        account,
        overview,
        history: overview?.followerHistory.map((point) => point.followers) ?? [],
        search: { account: account.id }
      }
    }), [profiles, accounts])
  const zone = date.timeZone
  const upcoming = AsyncResult.isSuccess(open) ?
    open.value.flatMap((item) => {
      if (item.status !== "scheduled" || !item.scheduledAt || item.scheduledAt.epochMilliseconds < now) return []
      const at = new TZDate(item.scheduledAt.epochMilliseconds, zone)
      return [{ item, at, search: { week: format(at, "yyyy-MM-dd"), view: "day" as const } }]
    }).toSorted((a, b) => a.at.getTime() - b.at.getTime()).slice(0, 4) :
    undefined
  return (
    <div className="grid min-w-0 gap-7">
      <section className="grid min-w-0 gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <h2 className="text-lg font-bold max-sm:sr-only">Your accounts</h2>
          <div className="flex items-center gap-4 max-sm:w-full max-sm:justify-between">
            <Link to="/growth" className={link}>
              Growth <ChevronRightIcon className="size-4" />
            </Link>
            <Link
              to="/suggestions"
              className="inline-flex min-h-9 min-w-44 items-center justify-center gap-2 rounded-full bg-ink px-4 text-sm font-bold text-on-ink hover:opacity-90 focus-ring"
            >
              <InboxIcon className="size-4" />Suggestions{review?.length ? ` (${review.length})` : ""}
            </Link>
          </div>
        </div>
        {AsyncResult.isFailure(profiles) ?
          <LoadProblem onRetry={retryProfiles}>Couldn't load account activity.</LoadProblem> :
          (
            <Skeleton loading={pending || !AsyncResult.isSuccess(profiles)} label="Loading account activity">
              <div className="grid min-w-0 gap-3 max-sm:flex max-sm:snap-x max-sm:snap-mandatory max-sm:overflow-x-auto max-sm:[scrollbar-width:none] sm:grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))]">
                {rows.map(({ account, overview, history, search }) => {
                  const ref = refs.get(account.id)!
                  const followers = overview?.followers
                  const previous = overview?.followersWeekAgo
                  const change = followers != null && previous != null ? followers - previous : null
                  const count = AsyncResult.isSuccess(waiting)
                    ? waiting.value.filter((entry) => entry.accountId === account.id).length
                    : undefined
                  const suggestions = review?.filter((entry) => entry.accountId === account.id).length
                  return (
                    <article
                      key={account.id}
                      className="grid min-w-0 gap-4 rounded-2xl bg-bg-2 p-4 max-sm:w-[88%] max-sm:shrink-0 max-sm:snap-start max-sm:only:w-full sm:p-5"
                    >
                      <div className="flex min-h-[2.45rem] min-w-0 items-center gap-3">
                        <AccountAvatar account={ref} size="md" />
                        <div className="min-w-0">
                          <h3 className="truncate text-[15px] font-bold">{ref.name || "@" + account.handle}</h3>
                          {ref.name && <p className="truncate text-[13px] text-fg-muted">@{account.handle}</p>}
                        </div>
                      </div>
                      <div className="flex min-w-0 items-end justify-between gap-3">
                        <div>
                          <p className="text-[13px] text-fg-muted">Followers</p>
                          <div className="flex items-baseline gap-2 tabular">
                            <strong className="text-[28px] leading-9 tracking-tight">
                              {followers == null ? "—" : number.format(followers)}
                            </strong>
                            {change !== null && (
                              <span
                                className={"text-[13px] font-medium " +
                                  (change > 0 ? "text-valid-fg" : change < 0 ? "text-danger-fg" : "text-fg-muted")}
                              >
                                {signed.format(change)} in 7d
                              </span>
                            )}
                          </div>
                        </div>
                        {history.length > 1 && (
                          <div className="w-2/5 min-w-0 max-w-52">
                            <Sparkline values={history} height={48} label="Followers over 7 days" />
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-fg-muted">
                        <Link
                          className="inline-flex items-center gap-1.5 rounded-sm hover:text-accent-700 focus-ring"
                          to="/people"
                          search={search}
                        >
                          <MessageCircleIcon className="size-4" />
                          <strong className="min-w-[1ch] text-fg tabular">{count}</strong> waiting
                        </Link>
                        <span className="inline-flex items-center gap-1.5">
                          <InboxIcon className="size-4" />
                          <strong className="min-w-[2ch] text-right text-fg tabular">{suggestions}</strong> to review
                        </span>
                      </div>
                    </article>
                  )
                })}
              </div>
            </Skeleton>
          )}
      </section>
      <div className="grid min-w-0 items-start gap-8 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] xl:gap-14">
        <section className="min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Awaiting a reply</h2>
            <Link className={link} to="/people">
              People <ChevronRightIcon className="size-4" />
            </Link>
          </div>
          {AsyncResult.isFailure(waiting) ?
            <LoadProblem onRetry={retryWaiting}>Couldn't load conversations.</LoadProblem> :
            pending || !AsyncResult.isSuccess(waiting) ?
            loadingConversations :
            waiting.value.length === 0 ?
            <p className="py-4 text-fg-muted">No unanswered conversations.</p> :
            waiting.value.slice(0, 4).map((entry) => (
              <Conversation key={waitingKey(entry)} entry={entry} account={refs.get(entry.accountId)!} date={date} />
            ))}
        </section>
        <section className="min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Coming up</h2>
            <Link className={link} to="/calendar">
              Calendar <ChevronRightIcon className="size-4" />
            </Link>
          </div>
          {AsyncResult.isFailure(open) ?
            <LoadProblem onRetry={retryOpen}>Couldn't load scheduled drafts.</LoadProblem> :
            pending || !upcoming ?
            loadingSchedule :
            upcoming.length === 0 ?
            <p className="py-4 text-fg-muted">No upcoming posts.</p> :
            upcoming.map(({ item, at, search }, index) => {
              const account = refs.get(item.accountId)!
              const first = index === 0 || !isSameDay(at, upcoming[index - 1]!.at)
              return (
                <div key={item.id}>
                  {first && (
                    <h3 className="flex items-center gap-2 pb-1 pt-4 text-sm font-semibold text-fg-muted">
                      <CalendarDaysIcon className="size-4" />
                      {isSameDay(at, date) ? "Today" : format(at, "EEEE, MMM d")}
                    </h3>
                  )}
                  <Link
                    to="/calendar"
                    search={search}
                    className="group flex min-w-0 items-start gap-3 rounded-lg py-4 focus-ring"
                  >
                    <time dateTime={at.toISOString()} className="mt-1 shrink-0 text-sm font-semibold tabular">
                      {format(at, "HH:mm")}
                    </time>
                    <div className="grid min-w-0 flex-1 gap-1.5">
                      <span className="flex items-center gap-2 text-sm font-medium text-fg-muted">
                        <AccountAvatar account={account} size="sm" />@{account.handle}
                      </span>
                      <p className="line-clamp-3 text-[15px] leading-[21px] [overflow-wrap:anywhere] group-hover:underline">
                        {textOf(effectiveDraft(item))}
                      </p>
                    </div>
                    <ChevronRightIcon className="mt-1 size-4 shrink-0 text-icon group-hover:text-fg" />
                  </Link>
                </div>
              )
            })}
        </section>
      </div>
    </div>
  )
}
