/**
 * One agent: what it uses, what it may do and its last runs. Never shows its instructions or saved inputs.
 * @stability unstable
 * @since 0.0.1
 */
import { AppIdentities, AppLabel } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { useFormat } from "@envoyos/ui/format-provider"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { AsyncResult } from "effect/reactivity"
import { type ReactNode, use } from "react"

import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/humanize.ts"
import { operationsAtom } from "../../connections/atoms/tools.ts"
import { agentRunsAtom } from "../atoms/agents.ts"
import { grantKey, grantName } from "../model/agentAccess.ts"
import type { AgentRow } from "../model/agentListings.tsx"
import { modelTitle } from "../model/defaultModels.ts"
import { PauseAgents } from "./PauseAgents.tsx"
import { ProviderName } from "./ProviderName.tsx"

const shownRuns = 3

const list = "divide-y divide-divider overflow-hidden rounded-xl bg-field"
const row = "flex min-h-9 items-center justify-between gap-4 px-3 py-2"

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2">
      <h3 className="text-xs text-fg-muted">{title}</h3>
      {children}
    </section>
  )
}

function Facts({ items }: { items: ReadonlyArray<readonly [label: string, value: ReactNode]> }) {
  return (
    <dl className={list}>
      {items.map(([label, value]) => (
        <div key={label} className={row}>
          <dt className="text-fg-muted">{label}</dt>
          <dd className="min-w-0 text-right wrap-anywhere tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * The details dialog of one agent.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AgentDetails({ agent, close }: { agent: AgentRow; close: () => void }) {
  const format = useFormat()
  const app = use(AppIdentities).get(agent.app)
  const { definition, model } = agent

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="sm:w-[480px]">
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">{humanize(agent.name)}</DialogTitle>
        </DialogHeader>
        <DialogBody className="grid grid-cols-1 gap-4">
          {definition
            ? (
              <>
                <Facts
                  items={[
                    ["App", <AppLabel key="app" app={agent.app} />],
                    [
                      "Model",
                      model
                        ? <ProviderName provider={model.provider}>{modelTitle(model.name)}</ProviderName>
                        : humanize(definition.profile)
                    ],
                    ["Most per run", format.money(definition.maxCost)],
                    ["Time limit", format.duration(definition.timeout)]
                  ]}
                />
                <AgentAbilities definition={definition} />
              </>
            )
            : <p className="text-fg-muted">Couldn’t read this agent’s settings.</p>}
          <RecentRuns agent={agent} />
          {definition && (
            <Disclosure label="More details">
              <Facts
                items={[
                  ["Data it may see", humanize(definition.privacy)],
                  ["Turns per run", format.number(definition.maxTurns)],
                  ["Tool uses per run", format.number(definition.maxTools)],
                  ["Tokens per turn", format.number(definition.maxTokens)],
                  ["Remembers past runs", definition.memory ? "Yes" : "No"],
                  ["Other agents it may start", format.number(definition.children?.length ?? 0)],
                  ...definition.skills.length
                    ? [["Skills", definition.skills.map(humanize).join(", ")] as const]
                    : [],
                  ["Times changed", format.number(agent.revision - 1)]
                ]}
              />
            </Disclosure>
          )}
        </DialogBody>
        <DialogFooter className="items-center">
          {agent.globalPaused
            ? <p className="mr-auto text-xs text-warning-fg">All agents are paused.</p>
            : <PauseAgents app={agent.app} {...app && { name: app.name }} paused={agent.paused} />}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function AgentAbilities({ definition }: { definition: NonNullable<AgentRow["definition"]> }) {
  const operations = useAtomValue(operationsAtom)

  function approval(grant: typeof definition.grants[number]) {
    if (grant._tag === "operation") return "Asks before changes"
    if (AsyncResult.isInitial(operations)) return <SkeletonBox height={12} width={72} />

    const operation = AsyncResult.isSuccess(operations)
      ? operations.value.find((item) => item.name === grant.operation)
      : undefined

    return operation ? operation.approval ? "Asks first" : "On its own" : "Unknown"
  }

  return (
    <Section title="It can">
      {definition.grants.length
        ? (
          <ul className={list}>
            {definition.grants.map((grant) => (
              <li key={grantKey(grant)} className={row}>
                <span className="min-w-0 wrap-anywhere" title={grantName(grant)}>{humanize(grant.operation)}</span>
                <span className="shrink-0 text-xs text-fg-muted">{approval(grant)}</span>
              </li>
            ))}
          </ul>
        )
        : <p>Only read what it is given and answer.</p>}
    </Section>
  )
}

function RecentRuns({ agent }: { agent: AgentRow }) {
  const { href } = useScreen()
  const format = useFormat()
  const runs = useAtomValue(agentRunsAtom)
  const refresh = useAtomRefresh(agentRunsAtom)

  const recent = AsyncResult.isSuccess(runs)
    ? runs.value.filter((run) => run.agent === agent.id).slice(0, shownRuns)
    : []
  const now = Date.now()

  return (
    <Section title="Recent runs">
      {AsyncResult.isFailure(runs)
        ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2">
            Couldn’t load its runs.
            <Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>
          </div>
        )
        : !AsyncResult.isSuccess(runs)
        ? <SkeletonBox width="100%" height={108} />
        : !recent.length
        ? <p>It hasn’t run yet.</p>
        : (
          <ul className={list}>
            {recent.map((run) => (
              <li key={run.id}>
                <a href={href("agent-runs", run.id)} className={row + " focus-ring hover:bg-hover"}>
                  <span className="tabular-nums">{format.when(run.created, now)}</span>
                  <Status row={{ status: run.status }} />
                </a>
              </li>
            ))}
          </ul>
        )}
    </Section>
  )
}
