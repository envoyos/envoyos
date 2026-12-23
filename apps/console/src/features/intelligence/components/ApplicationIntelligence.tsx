/**
 * An application's AI spend and model access, on its application page.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { ArrowUpRight, ChartLineIcon, SparklesIcon } from "@envoyos/ui/icons"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Sparkline } from "@envoyos/ui/sparkline"
import { AsyncResult } from "effect/reactivity"

import { ApplicationPanel } from "../../../components/ApplicationPanel.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/humanize.ts"
import { profilesAtom } from "../atoms/profiles.ts"
import { costsAtom, rangeStart, utcDayAtom } from "../atoms/usage.ts"
import { thirtyDayUsage } from "../model/spend.ts"

/**
 * Show the app's last 30 days of AI spend and the models its roles use. Each panel loads and fails on its own.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationIntelligence({ app }: { app: string }) {
  const { href } = useScreen()
  const format = useFormat()
  const models = useAtomValue(profilesAtom)
  const refreshModels = useAtomRefresh(profilesAtom)
  const from = rangeStart(30, useAtomValue(utcDayAtom))
  const usage = useAtomValue(costsAtom(from))
  const refreshUsage = useAtomRefresh(costsAtom(from))

  const assignments = AsyncResult.isSuccess(models)
    ? models.value.flatMap((profile) =>
      (profile.roles ?? []).filter((item) => item.app === app).map((item) => ({ role: item.role, profile }))
    )
    : []
  const { spend, requests, daily } = thirtyDayUsage(
    AsyncResult.isSuccess(usage) ? usage.value.filter((row) => row.app === app) : []
  )
  const query = "&app=" + encodeURIComponent(app)
  const action = buttonVariants({ variant: "secondary", size: "sm" })

  return (
    <div className="grid min-w-0 items-start gap-4 @min-[720px]:grid-cols-2">
      <ApplicationPanel
        title="AI spend (30 days)"
        icon={ChartLineIcon}
        action={
          <a className={action} href={href("usage") + query} aria-label="View usage breakdown">
            View usage <ArrowUpRight />
          </a>
        }
      >
        <div className="grid min-h-[122px] content-between gap-3 p-4">
          {AsyncResult.isFailure(usage) ?
            (
              <div role="alert" className="flex items-center justify-between gap-2 text-xs text-fg-muted">
                Couldn’t load usage.
                <Button size="sm" variant="secondary" onClick={refreshUsage}>Retry</Button>
              </div>
            ) :
            AsyncResult.isInitial(usage) ?
            (
              <div role="status" className="flex h-11 items-center justify-between gap-4">
                <span className="sr-only">Loading AI spend</span>
                <div className="grid gap-2">
                  <SkeletonBox width={62} height={20} />
                  <SkeletonBox width={82} height={12} />
                </div>
                <SkeletonBox width="50%" height={40} />
              </div>
            ) :
            (
              <div className="flex items-center justify-between gap-4">
                <div className="shrink-0 tabular-nums">
                  <strong className="text-xl font-medium tracking-tight text-ink">{format.money(spend)}</strong>
                  <p className="text-xs text-fg-muted">
                    {format.number(requests)} {requests === 1 ? "request" : "requests"}
                  </p>
                </div>
                <div className="min-w-0 w-1/2" aria-hidden="true">
                  {requests > 0 && <Sparkline values={daily} />}
                </div>
              </div>
            )}
          <a
            className="focus-ring inline-flex items-center gap-1 justify-self-start text-xs text-fg-muted hover:text-fg"
            href={href("budgets") + query}
          >
            Manage budgets <ArrowUpRight size={11} />
          </a>
        </div>
      </ApplicationPanel>
      <ApplicationPanel
        title="Model access"
        icon={SparklesIcon}
        action={
          <a className={action} href={href("ai-access") + query}>
            Manage access <ArrowUpRight />
          </a>
        }
      >
        {AsyncResult.isFailure(models) ?
          (
            <div role="alert" className="flex items-center justify-between gap-2 p-4 text-xs text-fg-muted">
              Couldn’t load models.
              <Button size="sm" variant="secondary" onClick={refreshModels}>Retry</Button>
            </div>
          ) :
          AsyncResult.isInitial(models) ?
          (
            <div role="status" className="divide-y divide-hairline">
              <span className="sr-only">Loading model access</span>
              {[0, 1].map((index) => (
                <div key={index} className="flex h-[61px] items-center gap-3 px-4">
                  <SkeletonBox width={20} height={20} />
                  <div className="grid gap-2">
                    <SkeletonBox width={88} height={13} />
                    <SkeletonBox width={136} height={12} />
                  </div>
                </div>
              ))}
            </div>
          ) :
          !assignments.length ?
          (
            <p className="grid min-h-[122px] place-content-center p-4 text-xs text-fg-muted">
              No models assigned to this app.
            </p>
          ) :
          (
            <ul className="divide-y divide-hairline">
              {assignments.map(({ role, profile }) => (
                <li key={role} className="flex min-h-[61px] items-center gap-3 px-4 py-3">
                  <ProviderMark provider={profile.provider} />
                  <div className="grid min-w-0 flex-1 gap-0.5">
                    <span className="truncate" title={role}>{humanize(role)}</span>
                    <span className="truncate text-xs text-fg-muted" title={profile.name}>
                      {profile.model}
                    </span>
                  </div>
                  {!profile.enabled && <StatusValue name="Disabled" />}
                </li>
              ))}
            </ul>
          )}
      </ApplicationPanel>
    </div>
  )
}
