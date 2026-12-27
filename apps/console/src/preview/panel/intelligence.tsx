/**
 * The panel's Intelligence section: controls that put provider keys, profiles, budgets, AI requests, agent runs and
 * MCP clients into each state the screens show, each through an action from `actions/intelligence.ts` or
 * `actions/agents.ts`. The fresh install scenario shows every screen with no data yet.
 * @stability unstable
 * @since 0.0.1
 */
import { stateAtom, worldOf } from "@envoyos/preview/PanelAtoms"
import { Act, Group, RecordPicker, Row } from "@envoyos/preview/PanelControls"
import { useAtomValue } from "@envoyos/react/Runtime"
import { useState } from "react"

import {
  addMcpClient,
  advanceAgentRun,
  cancelAgentRun,
  closeMcpSession,
  finishAgentRun,
  removeMcpClient,
  requestMcpConsent,
  setMcpChanges,
  startAgentRun,
  stopAgents
} from "../actions/agents.ts"
import {
  connectProvider,
  disconnectProvider,
  enableModel,
  failProvider,
  nextId,
  testProvider
} from "../actions/intelligence.ts"
import { breachBudget, removeBudget, setBudget, settleRequest } from "../actions/spend.ts"
import { consentId } from "../world/agents.ts"
import type { World } from "../world/World.ts"

// Keep the pick while it exists; fall back to the first record once an action removes it.
const pickOf = <R,>(records: ReadonlyArray<R>, id: (record: R) => string, chosen: string | undefined) =>
  records.find((record) => id(record) === chosen) ? chosen : records[0] && id(records[0])

function Providers({ world }: { readonly world: World }) {
  const { connections, failing } = world.intelligence
  const [chosen, pick] = useState<string>()
  const picked = pickOf(connections, (item) => item.id, chosen)
  const fails = picked !== undefined && failing.includes(picked)
  const id = nextId("provider", connections.map((item) => item.id))

  return (
    <Group title="Providers" hint="A failing key answers Reauthorize when the owner tests it on Providers.">
      <RecordPicker
        label="Provider key"
        records={connections}
        id={(item) => item.id}
        describe={(item) => item.name + (failing.includes(item.id) ? " (failing)" : "")}
        value={picked}
        onChange={pick}
      />
      {picked && (
        <Row label="Key">
          <Act entry={failProvider(picked, !fails)}>{fails ? "Accept the key again" : "Make the key fail"}</Act>
          <Act entry={testProvider(picked)}>Test it</Act>
          <Act entry={disconnectProvider(picked)} tone="danger">Disconnect it</Act>
        </Row>
      )}
      <Row label="Connect">
        <Act entry={connectProvider(id, "anthropic", "Anthropic " + (connections.length + 1))}>Anthropic key</Act>
        <Act
          entry={connectProvider(
            nextId("provider", [...connections.map((item) => item.id), id]),
            "google",
            "Google " + (connections.length + 1)
          )}
        >
          Google key
        </Act>
      </Row>
    </Group>
  )
}

function Profiles({ world }: { readonly world: World }) {
  const { profiles } = world.intelligence
  const [chosen, pick] = useState<string>()
  const picked = profiles.find((item) => item.name === pickOf(profiles, (item) => item.name, chosen))

  return (
    <Group title="Profiles">
      <RecordPicker
        label="Profile"
        records={profiles}
        id={(item) => item.name}
        describe={(item) => item.name + (item.enabled ? "" : " (off)")}
        value={picked?.name}
        onChange={pick}
      />
      {picked && (
        <Act entry={enableModel(picked.name, !picked.enabled)}>
          {picked.enabled ? "Turn the model off" : "Turn the model on"}
        </Act>
      )}
    </Group>
  )
}

function Budgets({ world }: { readonly world: World }) {
  const { budgets, requests } = world.intelligence
  const [chosen, pick] = useState<string>()
  const picked = pickOf(budgets, (item) => item.id, chosen)
  const unsettled = requests.find((item) => item.cost === null)

  return (
    <Group title="Budgets and spend" hint="A breached budget blocks new agent runs unless it only notifies.">
      <RecordPicker
        label="Budget"
        records={budgets}
        id={(item) => item.id}
        describe={(item) => [item.config.period, item.config.app ?? item.config.agent ?? "everything"].join(" for ")}
        value={picked}
        onChange={pick}
      />
      <Row label="Budget">
        {picked && <Act entry={breachBudget(picked)} tone="danger">Spend past the limit</Act>}
        {picked && <Act entry={removeBudget(picked)}>Remove it</Act>}
        <Act entry={setBudget(nextId("budget", budgets.map((item) => item.id)), { period: "day", limit: 1_000_000 })}>
          Add a daily budget
        </Act>
      </Row>
      {unsettled && <Act entry={settleRequest(unsettled.id, 2400)}>Settle the unresolved request</Act>}
    </Group>
  )
}

const activeStatuses = new Set(["queued", "running", "waiting_children", "waiting_approval"])

function Agents({ world }: { readonly world: World }) {
  const { list, runs, paused } = world.intelligence.agents
  const [agent, pickAgent] = useState<string>()
  const [run, pickRun] = useState<string>()
  const active = runs.filter((item) => activeStatuses.has(item.status))
  const pickedAgent = pickOf(list, (item) => item.id, agent)
  const pickedRun = pickOf(active, (item) => item.id, run)

  return (
    <Group title="Agents" hint="Each step of a run reaches the run list and the run page through the live stream.">
      <Act entry={stopAgents(!paused, null)} tone={paused ? "default" : "danger"}>
        {paused ? "Resume every agent" : "Pause every agent"}
      </Act>
      <RecordPicker
        label="Agent"
        records={list}
        id={(item) => item.id}
        describe={(item) => item.name}
        value={pickedAgent}
        onChange={pickAgent}
      />
      {pickedAgent && (
        <Act entry={startAgentRun(nextId("agentRun", runs.map((item) => item.id)), pickedAgent)}>Start a run</Act>
      )}
      <RecordPicker
        label="Active run"
        records={active}
        id={(item) => item.id}
        describe={(item) => (list.find((agent) => agent.id === item.agent)?.name ?? "Run") + " (" + item.status + ")"}
        value={pickedRun}
        onChange={pickRun}
      />
      {pickedRun && (
        <Row label="Run">
          <Act entry={advanceAgentRun(pickedRun)}>Next step</Act>
          <Act entry={finishAgentRun(pickedRun, "waiting_approval")}>Wait for approval</Act>
          <Act entry={finishAgentRun(pickedRun, "completed")}>Complete</Act>
          <Act entry={finishAgentRun(pickedRun, "failed")} tone="danger">Fail</Act>
          <Act entry={cancelAgentRun(pickedRun)} tone="danger">Cancel</Act>
        </Row>
      )}
    </Group>
  )
}

function Mcp({ world }: { readonly world: World }) {
  const { clients, sessions, requests } = world.intelligence.mcp
  const [chosen, pick] = useState<string>()
  const live = clients.filter((item) => !item.revoked)
  const picked = pickOf(live, (item) => item.id, chosen)
  const client = live.find((item) => item.id === picked)
  const open = sessions.find((item) => item.client === picked && !item.closed)

  return (
    <Group title="MCP" hint="A consent request opens from Go to as MCP consent.">
      <Row label="Clients">
        <Act entry={requestMcpConsent(consentId(requests.length + clients.length + 1), "EnvoyOS Desktop")}>
          Ask for consent
        </Act>
        <Act
          entry={addMcpClient(
            nextId("mcpClient", clients.map((item) => item.id)),
            "Editor " + (clients.length + 1),
            null
          )}
        >
          Add a client
        </Act>
      </Row>
      <RecordPicker
        label="Client"
        records={live}
        id={(item) => item.id}
        describe={(item) => item.name}
        value={picked}
        onChange={pick}
      />
      {picked && (
        <Row label="Client">
          {open && <Act entry={closeMcpSession(open.id)}>Close its session</Act>}
          {client && (
            <Act entry={setMcpChanges(client.id, client.changes === "allow" ? "ask" : "allow")}>
              {client.changes === "allow" ? "Make it ask first" : "Let it make changes"}
            </Act>
          )}
          <Act entry={removeMcpClient(picked)} tone="danger">Remove it</Act>
        </Row>
      )}
    </Group>
  )
}

/**
 * The Intelligence section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function IntelligenceSection() {
  const world = worldOf<World>(useAtomValue(stateAtom))

  return (
    <>
      <Providers world={world} />
      <Profiles world={world} />
      <Budgets world={world} />
      <Agents world={world} />
      <Mcp world={world} />
    </>
  )
}
