/**
 * The panel's Connections section: controls that put accounts, app access, tool requests and webhooks into each
 * state the Connections pages show, each through an action from `actions/connections.ts`.
 * @stability unstable
 * @since 0.0.1
 */
import { stateAtom, worldOf } from "@envoyos/preview/PanelAtoms"
import { Act, Group, RecordPicker } from "@envoyos/preview/PanelControls"
import { useAtomValue } from "@envoyos/react/Runtime"
import { useState } from "react"

import {
  clearConnections,
  connectAccount,
  createBinding,
  degradeAccount,
  disconnectAccount,
  expireAccount,
  reauthorizeAccount,
  removeBinding,
  requestSetup
} from "../actions/connections.ts"
import { decideTool, loseTool, runTool } from "../actions/tools.ts"
import { createWebhook, deliverWebhook, redeliver, rotateWebhook } from "../actions/webhooks.ts"
import { grantOf, sampleInput } from "../world/connections.ts"
import { builtIn } from "../world/operations.ts"
import type { World } from "../world/World.ts"

// Keep the pick while it still names a record; otherwise fall back to the first one.
function usePick<R extends { readonly id: string }>(records: ReadonlyArray<R>) {
  const [chosen, pick] = useState<string | undefined>()
  const picked = records.find((record) => record.id === chosen) ?? records[0]

  return [picked, pick] as const
}

function Accounts({ world }: { readonly world: World }) {
  const { accounts } = world.connections
  const [account, pick] = usePick(accounts)

  return (
    <Group
      title="Accounts"
      hint="Sign-in leaves for the provider in live. Here the provider's answer comes from these buttons."
    >
      <span className="flex flex-wrap gap-2">
        <Act entry={connectAccount("google", "Personal", "", true)}>Finish Google sign-in</Act>
        <Act entry={connectAccount("github", "GitHub", "", true)}>Finish GitHub sign-in</Act>
        <Act entry={connectAccount("posthog", "PostHog", "https://eu.posthog.com", false)}>Add PostHog key</Act>
      </span>
      <RecordPicker
        label="Account"
        records={accounts}
        id={(item) => item.id}
        describe={(item) => item.label + " (" + item.provider + ", " + item.state + ", " + item.health + ")"}
        value={account?.id}
        onChange={pick}
      />
      {account && (
        <span className="flex flex-wrap gap-2">
          <Act entry={expireAccount(account.id)}>Needs sign-in again</Act>
          <Act entry={degradeAccount(account.id)}>Failing calls</Act>
          <Act entry={reauthorizeAccount(account.id)}>Reauthorize</Act>
          <Act entry={disconnectAccount(account.id)} tone="danger">Disconnect</Act>
        </span>
      )}
    </Group>
  )
}

function Access({ world }: { readonly world: World }) {
  const { accounts, bindings, sequence } = world.connections
  const active = bindings.filter((binding) => binding.active)
  const [binding, pick] = usePick(active)
  const read = binding?.operations.find((operation) => !builtIn(operation)?.approval)
  const write = binding?.operations.find((operation) => builtIn(operation)?.approval)
  const account = accounts.find((item) => item.state === "active")
  const key = "panel-" + sequence

  return (
    <Group title="App access and requests" hint="A write waits on the Requests page until the owner approves it.">
      <RecordPicker
        label="App access"
        records={active}
        id={(item) => item.id}
        describe={(item) => item.app + " " + item.slot + " (" + item.provider + ")"}
        value={binding?.id}
        onChange={pick}
      />
      {binding && (
        <span className="flex flex-wrap gap-2">
          {read && (
            <Act entry={runTool(binding.id, binding.revision, read, sampleInput(read), key, "app")}>Run a read</Act>
          )}
          {write && (
            <Act entry={runTool(binding.id, binding.revision, write, sampleInput(write), key, "owner")}>
              Request a write
            </Act>
          )}
          <Act entry={removeBinding(binding.id, binding.revision, null)} tone="danger">Revoke access</Act>
        </span>
      )}
      <span className="flex flex-wrap gap-2">
        {account && (
          <Act
            entry={createBinding({
              app: "photos",
              slot: "account",
              connection: account.id,
              kind: grantOf(account.provider).kind,
              target: grantOf(account.provider).target,
              operations: grantOf(account.provider).operations
            })}
          >
            Grant Photos access to {account.label}
          </Act>
        )}
        <Act entry={requestSetup("journal", "calendar")}>Journal asks for an account</Act>
      </span>
      <Requests world={world} />
    </Group>
  )
}

function Requests({ world }: { readonly world: World }) {
  const open = world.connections.executions.filter((item) => item.state === "pending" || item.state === "unknown")
  const settled = world.connections.executions.filter((item) => item.state === "completed").slice(0, 20)
  const [request, pick] = usePick(open)
  const [done, pickDone] = usePick(settled)

  return (
    <>
      <RecordPicker
        label="Waiting request"
        records={open}
        id={(item) => item.id}
        describe={(item) => item.operation + " for " + item.app + " (" + item.state + ")"}
        value={request?.id}
        onChange={pick}
      />
      {request && (
        <span className="flex flex-wrap gap-2">
          <Act entry={decideTool(request.id, request.digest, request.state === "unknown" ? "confirmed" : "approve")}>
            {request.state === "unknown" ? "Confirm it happened" : "Approve"}
          </Act>
          <Act entry={decideTool(request.id, request.digest, request.state === "unknown" ? "absent" : "reject")}>
            {request.state === "unknown" ? "It never happened" : "Reject"}
          </Act>
        </span>
      )}
      <RecordPicker
        label="Completed request"
        records={settled}
        id={(item) => item.id}
        describe={(item) => item.operation + " for " + item.app}
        value={done?.id}
        onChange={pickDone}
      />
      {done && <Act entry={loseTool(done.id)}>Lose its outcome</Act>}
    </>
  )
}

function Webhooks({ world }: { readonly world: World }) {
  const { webhooks, histories } = world.connections
  const [webhook, pick] = usePick(webhooks)
  const failed = histories.find((history) => history.webhook === webhook?.id)?.outgoing.find((delivery) =>
    delivery.state === "failed"
  )

  return (
    <Group title="Webhooks" hint="Each delivery reaches the open webhook page through the live stream.">
      <RecordPicker
        label="Webhook"
        records={webhooks}
        id={(item) => item.id}
        describe={(item) => item.label + (item.lastFailure ? " (failing)" : "")}
        value={webhook?.id}
        onChange={pick}
      />
      {webhook && (
        <span className="flex flex-wrap gap-2">
          <Act entry={deliverWebhook(webhook.id, false)}>Deliver an event</Act>
          <Act entry={deliverWebhook(webhook.id, true)} tone="danger">Fail a delivery</Act>
          {failed && <Act entry={redeliver(failed.id, "retry")}>Redeliver</Act>}
          <Act entry={rotateWebhook(webhook.id)}>Rotate secret</Act>
        </span>
      )}
      <Act
        entry={createWebhook("Release relay", ["release.published"], {
          app: "drive",
          destination: "https://hooks.example.com/relay"
        })}
      >
        Add an outgoing webhook
      </Act>
    </Group>
  )
}

/**
 * The Connections section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ConnectionsSection() {
  const world = worldOf<World>(useAtomValue(stateAtom))

  return (
    <>
      <Accounts world={world} />
      <Access world={world} />
      <Webhooks world={world} />
      <Group title="Empty" hint="Every Connections page shows what it shows before anything is connected.">
        <Act entry={clearConnections()} tone="danger">Show no data yet</Act>
      </Group>
    </>
  )
}
