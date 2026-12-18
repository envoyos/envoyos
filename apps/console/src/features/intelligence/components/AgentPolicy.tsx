/**
 * Show enforced run limits without rendering instructions or saved task inputs.
 * @stability unstable
 * @since 0.0.1
 */
import { definition } from "@envoyos/protocol/Agents"
import { useMutation, useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Schema } from "effect"
import { useState } from "react"

import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { type Entry, humanize } from "../../../lib/records.ts"
import { usd } from "../model/spend.ts"

/** @internal */
export function AgentControl({ app, paused }: { app?: string; paused: boolean }) {
  const { operator } = useScreen()
  const { submit, result } = useMutation(operator.command("pauseAgents"))
  const [pending, setPending] = useState(false)
  const saved = pending && !result.waiting && result._tag === "Success"

  useSavedChange(saved, "Agent access updated", () => setPending(false))

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant={paused ? "primary" : "secondary"}
        loading={pending && result.waiting}
        disabled={result.waiting}
        onClick={() => {
          setPending(true)
          submit({ key: crypto.randomUUID(), value: "", row: { ...(app && { app }), paused: !paused } })
        }}
      >
        {paused ? "Resume" : "Pause"} {app ? "app agents" : "all agents"}
      </Button>
      {pending && result._tag === "Failure" && (
        <span role="alert" className="text-xs text-danger">Couldn’t update agent access. Try again.</span>
      )}
    </div>
  )
}

/** @internal */
export function AgentPolicy({ row }: { row: Entry }) {
  const { operator, view } = useScreen()
  const { result } = useQuery(operator.list({ ...view, page: "integrations", id: "", before: "" }))
  const policy = row.definition
  if (!Schema.is(definition)(policy)) return <p className="text-fg-muted">Policy details unavailable.</p>

  return (
    <section className="grid min-w-0 gap-3 text-xs">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">
          Run policy <span className="ml-2 text-fg-muted">Revision {String(row.revision)}</span>
        </h3>
        <AgentControl app={String(row.app)} paused={row.paused === true} />
      </header>
      {row.globalPaused === true && <p className="text-warning-fg">All agents are paused.</p>}
      <dl className="grid grid-cols-2 gap-3 rounded-lg border border-hairline p-3 @md:grid-cols-3">
        {[
          ["Model profile", policy.profile],
          ["Input privacy", humanize(policy.privacy)],
          ["Time limit", policy.timeout / 1000 + " s"],
          ["Spend limit", usd(policy.maxCost)],
          ["Turns", policy.maxTurns],
          ["Tool calls", policy.maxTools],
          ["Tokens", policy.maxTokens.toLocaleString()],
          ["Memory", policy.memory ? "On" : "Off"],
          ["Delegates", policy.children?.length ?? 0]
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-fg-muted">{label}</dt>
            <dd className="mt-1 wrap-anywhere font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-2">
        <h3 className="font-medium">Allowed operations</h3>
        {policy.grants.length ?
          policy.grants.map((grant) => {
            const operation = result._tag === "Success" && result.value.find((item) => item.name === grant.operation)
            return (
              <p key={grant.binding + grant.operation} className="flex flex-wrap justify-between gap-2 text-fg-muted">
                <span className="grid gap-1 wrap-anywhere">
                  <span className="text-fg" title={grant.operation}>{humanize(grant.operation)}</span>
                  <code>{grant.target}</code>
                </span>
                <span className="flex items-center">
                  {operation
                    ? operation.approval ? "Approval required" : "Preapproved"
                    : result._tag === "Initial"
                    ? (
                      <>
                        <span className="sr-only">Checking approval</span>
                        <SkeletonBox height={12} width={108} />
                      </>
                    )
                    : "Check approval policy"}
                </span>
              </p>
            )
          }) :
          <p className="text-fg-muted">No connected tools</p>}
        {policy.skills.length > 0 && (
          <p className="wrap-anywhere text-fg-muted">
            <span className="mr-2 text-fg">Skills</span>
            {policy.skills.map(humanize).join(", ")}
          </p>
        )}
      </div>
    </section>
  )
}
