import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { flagLine, type HealthDay } from "@envoyos/tide-domain/health/Health"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { TimeChart, type TimeRange } from "@envoyos/tide-ui/tide/charts/time-chart"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { HeartPulseIcon } from "lucide-react"
import { useMemo } from "react"
import { CardEmpty } from "../../../components/CardEmpty.tsx"
import { DataCard } from "../../../components/DataCard.tsx"
import { appName } from "../../../lib/identity.ts"
import { healthAtom } from "../atoms/health.ts"
import { dayWords, followerPoints, reachPoints } from "../model/health.ts"

const ICON = <HeartPulseIcon />
const CARD = "rounded-[14px] bg-bg p-5 shadow-card dark:bg-bg-2"
const SIGNED = new Intl.NumberFormat("en", { signDisplay: "exceptZero" })
const signed = (value: number) => SIGNED.format(value).replace("-", "−")
const EMPTY_REACH = { title: "Reach shows after a few posts", line: "The median of each week's posts, day by day." }
const EMPTY_FOLLOWERS = { title: "Followers show after a few captures", line: "What each week gained or lost." }

function Charts({ days }: { readonly days: ReadonlyArray<HealthDay> }) {
  const reach = useMemo((): ReadonlyArray<TimeRange> => [
    { id: "28D", description: "Past 28 days", points: reachPoints(days) }
  ], [days])
  const followers = useMemo((): ReadonlyArray<TimeRange> => [
    { id: "28D", description: "Past 28 days", points: followerPoints(days) }
  ], [days])
  const usual = days[0]?.reachMedian28d ?? null
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-2">
      <div className={CARD}>
        <TimeChart title="Weekly median impressions" ranges={reach} height={160} empty={EMPTY_REACH} />
        {usual === null ? null : (
          <p className="mt-2 text-[13px] leading-[18px] text-fg-muted tabular">
            {`Usual over 28 days: ${Math.round(usual).toLocaleString("en")} impressions a post`}
          </p>
        )}
      </div>
      <div className={CARD}>
        <TimeChart
          title="Weekly follower change"
          ranges={followers}
          height={160}
          format={signed}
          empty={EMPTY_FOLLOWERS}
        />
      </div>
    </div>
  )
}

function FlaggedDays({ account, days }: { readonly account: Account; readonly days: ReadonlyArray<HealthDay> }) {
  const flagged = days.filter((day) => day.flags.length > 0)
  return (
    <DataCard title="Account alerts" line="Last 28 days, newest first">
      {flagged.length === 0 ?
        <p className="text-sm text-fg-muted">No alerts on the days recorded.</p> :
        (
          <ol className="flex flex-col [&>li+li]:shadow-[inset_0_1px_0_var(--color-hairline)]">
            {flagged.map((day) => (
              <li key={day.day} className="flex flex-col gap-1.5 py-3">
                <h3 className="text-[13px] leading-[18px] font-semibold text-fg-muted">{dayWords(day.day)}</h3>
                <ul className="flex flex-col gap-1 text-[14px] leading-5 text-fg">
                  {day.flags.map((flag) => <li key={flag.code}>{flagLine(account.handle, flag)}</li>)}
                </ul>
                <p className="text-[13px] leading-[18px] text-fg-muted text-pretty">
                  {day.explanation ?? "No explanation for this day."}
                </p>
              </li>
            ))}
          </ol>
        )}
    </DataCard>
  )
}

/**
 * Growth, Health for one account over four weeks: its reach (the median of each week's posts) and its followers
 * gained day by day, rings on the days with a flag, then those days with what was flagged and why.
 */
export function HealthTab({ account }: { readonly account: Account }) {
  const health = useAtomValue(healthAtom(account.id))
  const retry = useAtomRefresh(healthAtom(account.id))
  if (AsyncResult.isFailure(health)) {
    return <LoadProblem onRetry={retry}>Couldn't load this account's health.</LoadProblem>
  }
  if (!AsyncResult.isSuccess(health)) {
    return (
      <Skeleton loading label="Loading the account's health">
        <div className="grid gap-5 xl:grid-cols-2">
          <div className="h-6 w-48 xl:col-span-2" />
          <div className="h-72 rounded-2xl" />
          <div className="h-72 rounded-2xl" />
          <div className="h-32 rounded-2xl xl:col-span-2" />
        </div>
      </Skeleton>
    )
  }
  if (health.value.length === 0) {
    return (
      <div className={CARD}>
        <CardEmpty
          icon={ICON}
          title="Health shows after a day of captures"
          description={`${appName} checks each account once a day: its reach, posting, follows and replies.`}
        />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[17px] font-semibold">Account health</h2>
        <span className="text-sm text-fg-muted">
          {health.value.filter((day) => day.flags.length > 0).length} of {health.value.length} recorded days with alerts
        </span>
      </div>
      <Charts days={health.value} />
      <FlaggedDays account={account} days={health.value} />
    </div>
  )
}
