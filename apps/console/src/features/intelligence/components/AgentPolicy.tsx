/**
 * Show enforced run limits without rendering instructions or saved task inputs.
 * @stability unstable
 * @since 0.0.1
 */
import type { AgentSummary } from "@envoyos/api/Agents"
import { appName } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { useFormat } from "@envoyos/ui/format-provider"
import { PlayIcon } from "@envoyos/ui/icons"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Exit } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { RowMenu } from "../../../components/RowMenu.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { humanize } from "../../../lib/humanize.ts"
import { agentRunsAtom, operationsAtom, pauseAgents } from "../atoms/agents.ts"
import { grantKey, grantName } from "../model/agentAccess.ts"
import { AgentSetup, RevokeAgent } from "./AgentSetup.tsx"

type Agent = typeof AgentSummary.Type

/**
 * Pauses or resumes the agents of `app`, or every agent when `app` is absent. Pausing every agent asks first.
 * @internal
 */
export function AgentControl({ app, paused }: { app?: string; paused: boolean }) {
  const { notify } = useScreen()
  const pause = useWrite(pauseAgents)
  const [confirming, setConfirming] = useState(false)

  const scope = app ? "Agents for " + appName(app) : "All agents"
  // Pausing every agent stops work across the workspace, so it asks first. Resuming and one app's pause act at once.
  const asks = !app && !paused
  const submit = () =>
    pause.submit({ ...(app && { app }), paused: !paused }).then((exit) => {
      if (!Exit.isSuccess(exit)) return

      setConfirming(false)
      notify(scope + (paused ? " resumed" : " paused"))
    })

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant={paused ? "primary" : "secondary"}
        loading={pause.pending && !confirming}
        disabled={pause.pending}
        onClick={() => {
          if (!asks) return void submit()

          pause.reset()
          setConfirming(true)
        }}
      >
        {paused ? "Resume" : "Pause"} {app ? "app agents" : "all agents"}
      </Button>
      {pause.failure && !confirming && (
        <span role="alert" className="text-xs text-danger">
          {failureMessage(pause.result) ?? "Couldn’t update agent access. Try again."}
        </span>
      )}
      {confirming && (
        <Confirm
          title="Pause all agents?"
          action="Pause agents"
          danger
          pending={pause.pending}
          failure={AsyncResult.isFailure(pause.result) && !pause.pending
            ? failureMessage(pause.result) ?? "Couldn’t pause agents. Try again."
            : undefined}
          onCancel={() => setConfirming(false)}
          onConfirm={() => void submit()}
        >
          <p>Agents stop starting new work. Running steps finish. You can resume at any time.</p>
        </Confirm>
      )}
    </div>
  )
}

/**
 * The row menu for one agent: its policy, recent runs, edit and revoke.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AgentActions({ agent }: { agent: Agent }) {
  const [open, setOpen] = useState<"policy" | "runs" | "edit" | "revoke">()

  const close = () => setOpen(undefined)

  return (
    <>
      <RowMenu label={agent.name}>
        <DropdownMenuItem onSelect={() => setOpen("policy")}>Review policy</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setOpen("runs")}>Recent runs</DropdownMenuItem>
        {agent.definition !== undefined && (
          <DropdownMenuItem onSelect={() => setOpen("edit")}>Edit agent</DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => setOpen("revoke")}>Revoke agent</DropdownMenuItem>
      </RowMenu>
      {open === "edit" && <AgentSetup current={agent} close={close} />}
      {open === "revoke" && <RevokeAgent agent={agent} close={close} />}
      {(open === "policy" || open === "runs") && (
        <Dialog
          open
          onOpenChange={(next) => {
            if (!next) close()
          }}
        >
          <DialogContent className="sm:w-[480px]">
            <DialogHeader>
              <DialogTitle className="wrap-anywhere" title={agent.name}>{humanize(agent.name)}</DialogTitle>
            </DialogHeader>
            <DialogBody>
              {open === "policy" ? <AgentPolicy agent={agent} /> : <AgentRecentRuns agent={agent} />}
            </DialogBody>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}

function AgentRecentRuns({ agent }: { agent: Agent }) {
  const { href } = useScreen()
  const format = useFormat()
  const runs = useAtomValue(agentRunsAtom)
  const refresh = useAtomRefresh(agentRunsAtom)

  if (AsyncResult.isFailure(runs)) {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-fg-muted">
        Couldn’t load recent agent runs.
        <Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>
      </div>
    )
  }
  if (!AsyncResult.isSuccess(runs)) return <SkeletonBox width="100%" height={96} />

  const recent = runs.value.filter((run) => run.agent === agent.id).slice(0, 6)
  if (!recent.length) return <p className="text-fg-muted">No recent agent runs</p>

  const now = Date.now()

  return (
    <ul className="divide-y divide-hairline rounded-xl border border-hairline">
      {recent.map((run) => (
        <li key={run.id}>
          <a
            href={href("agent-runs", run.id)}
            className="flex items-center gap-3 px-4 py-2.5 hover:bg-hover"
          >
            <PlayIcon size={14} className="shrink-0 text-fg-muted" />
            <span className="min-w-0 flex-1 truncate tabular-nums text-fg-muted">
              {format.when(run.updated, now)}
            </span>
            <Status row={{ status: run.status }} />
          </a>
        </li>
      ))}
    </ul>
  )
}

/**
 * An agent's run policy: its model profile, limits and allowed operations with their approval rule.
 * @internal
 */
export function AgentPolicy({ agent }: { agent: Agent }) {
  const format = useFormat()
  const operations = useAtomValue(operationsAtom)

  const policy = agent.definition

  if (!policy) return <p className="text-fg-muted">Policy details unavailable.</p>

  return (
    <section className="grid min-w-0 gap-3 text-xs">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">
          Run policy <span className="ml-2 text-fg-muted">Revision {agent.revision}</span>
        </h3>
        <AgentControl app={agent.app} paused={agent.paused} />
      </header>
      {agent.globalPaused && <p className="text-warning-fg">All agents are paused.</p>}
      <dl className="grid grid-cols-2 gap-3 rounded-lg border border-hairline p-3 @md:grid-cols-3">
        {[
          ["Model profile", policy.profile],
          ["Input privacy", humanize(policy.privacy)],
          ["Time limit", format.duration(policy.timeout)],
          ["Spend limit", format.money(policy.maxCost, { exact: true })],
          ["Turns", policy.maxTurns],
          ["Tool calls", policy.maxTools],
          ["Tokens", format.number(policy.maxTokens)],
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
            if (grant._tag === "operation") {
              return (
                <p key={grantKey(grant)} className="flex flex-wrap justify-between gap-2 text-fg-muted">
                  <span className="grid gap-1 wrap-anywhere">
                    <span className="text-fg" title={grantName(grant)}>{humanize(grant.operation)}</span>
                    <code>{grant.app} version {grant.version}</code>
                  </span>
                  <span className="flex items-center">Approval required for changes</span>
                </p>
              )
            }

            const operation = AsyncResult.isSuccess(operations)
              ? operations.value.find((item) => item.name === grant.operation)
              : undefined

            return (
              <p key={grantKey(grant)} className="flex flex-wrap justify-between gap-2 text-fg-muted">
                <span className="grid gap-1 wrap-anywhere">
                  <span className="text-fg" title={grant.operation}>{humanize(grant.operation)}</span>
                  <code>{grant.target}</code>
                </span>
                <span className="flex items-center">
                  {operation
                    ? operation.approval ? "Approval required" : "Preapproved"
                    : AsyncResult.isInitial(operations)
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
          <p className="text-fg-muted">No tools</p>}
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
