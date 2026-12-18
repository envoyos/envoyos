import { useQuery } from "@envoyos/react/Requests"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { ArrowUpRight, ChartLineIcon, SparklesIcon } from "@envoyos/ui/icons"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Sparkline } from "@envoyos/ui/sparkline"
import { Schema } from "effect"

import { ApplicationPanel } from "../../../components/ApplicationPanel.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/records.ts"
import { thirtyDayUsage } from "../model/spend.ts"

const role = Schema.Struct({ app: Schema.String, role: Schema.String })

/** @internal */
export function ApplicationIntelligence({ app }: { app: string }) {
  const { operator, view, href } = useScreen()
  const list = { ...view, id: "", before: "" }
  const { result: models, refresh: refreshModels } = useQuery(operator.list({ ...list, page: "models" }))
  const { result: usage, refresh: refreshUsage } = useQuery(operator.list({ ...list, page: "usage" }))
  const assignments = models._tag === "Success" ?
    models.value.flatMap((profile) =>
      Array.isArray(profile.roles)
        ? profile.roles.filter(Schema.is(role)).filter((item) => item.app === app).map((item) => ({
          role: item.role,
          profile
        }))
        : []
    ) :
    []
  const { spend, requests, daily } = thirtyDayUsage(
    usage._tag === "Success" ? usage.value.filter((row) => row.app === app) : []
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
          {usage._tag === "Failure" ?
            (
              <div role="alert" className="flex items-center justify-between gap-2 text-xs text-fg-muted">
                Couldn’t load usage.
                <Button size="sm" variant="secondary" onClick={refreshUsage}>Retry</Button>
              </div>
            ) :
            usage._tag === "Initial" ?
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
                  <strong className="text-xl font-medium tracking-tight text-ink">{spend}</strong>
                  <p className="text-xs text-fg-muted">
                    {requests.toLocaleString()} {requests === 1 ? "request" : "requests"}
                  </p>
                </div>
                <div className="min-w-0 w-1/2" aria-hidden="true">
                  {requests > 0 && <Sparkline points={daily} />}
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
        {models._tag === "Failure" ?
          (
            <div role="alert" className="flex items-center justify-between gap-2 p-4 text-xs text-fg-muted">
              Couldn’t load models.
              <Button size="sm" variant="secondary" onClick={refreshModels}>Retry</Button>
            </div>
          ) :
          models._tag === "Initial" ?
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
                  <ProviderMark provider={String(profile.provider)} />
                  <div className="grid min-w-0 flex-1 gap-0.5">
                    <span className="truncate" title={role}>{humanize(role)}</span>
                    <span className="truncate text-xs text-fg-muted" title={String(profile.name)}>
                      {String(profile.model)}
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
