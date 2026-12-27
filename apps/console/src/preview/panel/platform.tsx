/**
 * The panel's Platform section: controls that put apps, the host, the platform release, the domain move and worker
 * machines into any state the screens show, each through an action.
 * @stability unstable
 * @since 0.0.1
 */
import { dispatchAtom, stateAtom, worldOf } from "@envoyos/preview/PanelAtoms"
import { Act, Choice, type ChoiceOption, Group, RecordPicker, Row } from "@envoyos/preview/PanelControls"
import type { DomainStage } from "@envoyos/protocol/Domains"
import { useAtomSet, useAtomValue } from "@envoyos/react/Runtime"
import { useState } from "react"

import { addDomain, setDomainStage, stepDomain } from "../actions/domains.ts"
import { drainMachine, pairMachine, revokeMachine, setMachineOnline } from "../actions/machines.ts"
import {
  type AppState,
  grantCapability,
  type HostState,
  installApp,
  revokeCapability,
  rollbackApp,
  setAppState,
  setFault,
  setHostState,
  setUpdateAvailable,
  uninstallApp,
  updateApp
} from "../actions/platform.ts"
import { type ReleaseState, setReleaseState } from "../actions/release.ts"
import { catalogApps, catalogCapabilities } from "../world/host.ts"
import type { PlatformFaults } from "../world/platform.ts"
import type { World } from "../world/World.ts"

const appStates: ReadonlyArray<ChoiceOption<AppState>> = [
  { value: "running", label: "Running" },
  { value: "unhealthy", label: "Unhealthy" },
  { value: "sleeping", label: "Sleeping" },
  { value: "paused", label: "Paused" },
  { value: "disabled", label: "Turned off" },
  { value: "updating", label: "Updating" },
  { value: "failed", label: "Failed" }
]

const hostStates: ReadonlyArray<ChoiceOption<HostState>> = [
  { value: "online", label: "Online" },
  { value: "degraded", label: "Degraded" },
  { value: "offline", label: "Offline" },
  { value: "absent", label: "No host" }
]

const releaseStates: ReadonlyArray<ChoiceOption<ReleaseState>> = [
  { value: "current", label: "Up to date" },
  { value: "available", label: "Update available" },
  { value: "scheduled", label: "Update scheduled" },
  { value: "pending", label: "Updating" },
  { value: "failing", label: "Update failed" },
  { value: "unmanaged", label: "Not managed by the host" }
]

const domainStages: ReadonlyArray<ChoiceOption<DomainStage | "none">> = [
  { value: "none", label: "No move" },
  { value: "requested", label: "Requested" },
  { value: "dns", label: "Waiting for DNS" },
  { value: "tls", label: "Waiting for HTTPS" },
  { value: "ready", label: "Ready to switch" },
  { value: "switching", label: "Switching" },
  { value: "verify", label: "Waiting for confirmation" },
  { value: "confirmed", label: "Confirmed" },
  { value: "rolledBack", label: "Rolled back" }
]

const faults: ReadonlyArray<readonly [keyof PlatformFaults, string]> = [
  ["install", "Installs fail"],
  ["update", "Updates fail"]
]

const onOff: ReadonlyArray<ChoiceOption<"off" | "on">> = [{ value: "off", label: "Off" }, { value: "on", label: "On" }]

function useWorld() {
  return worldOf<World>(useAtomValue(stateAtom))
}

function AppControls() {
  const world = useWorld()
  const dispatch = useAtomSet(dispatchAtom("platform.appState"))
  const [chosen, pick] = useState<string | undefined>()
  const [grant, pickGrant] = useState<string>(catalogCapabilities.optional[0])
  const apps = world.platform.installed
  const app = apps.find((item) => item.id === chosen) ?? apps[0]
  const managed = world.platform.host?.managed.find((item) => item.id === app?.id)
  const waiting = world.platform.host?.updates?.items.some((item) => item.id === app?.id) ?? false
  const running = world.platform.host?.history[0]
  const state: AppState = !managed || !app
    ? "running"
    : managed.sleeping
    ? "sleeping"
    : managed.paused
    ? "paused"
    : running?.phase === "running" && running.message === "Updating " + app.name + "."
    ? "updating"
    : managed.status === "failed"
    ? "failed"
    : managed.status === "disabled"
    ? "disabled"
    : managed.healthy
    ? "running"
    : "unhealthy"

  return (
    <Group title="Apps" hint="Applications, Updates and each app's tabs follow the app you change here.">
      <RecordPicker
        label="App"
        records={apps}
        id={(item) => item.id}
        describe={(item) => item.name + " " + item.version}
        value={app?.id}
        onChange={pick}
      />
      {app && (
        <>
          <Row label="State">
            <Choice
              label="App state"
              value={state}
              options={appStates}
              onChange={(next) => dispatch(setAppState(app.id, next))}
            />
          </Row>
          <div className="flex flex-wrap gap-2">
            <Act entry={setUpdateAvailable(app.id, !waiting)}>
              {waiting ? "Withdraw its update" : "Offer an update"}
            </Act>
            <Act entry={updateApp(app.id)}>Apply its update</Act>
            <Act entry={rollbackApp(app.id)}>Roll back</Act>
            <Act entry={uninstallApp(app.id)} tone="danger">Uninstall</Act>
          </div>
          <Row label="Permission">
            <RecordPicker
              label="Permission"
              records={catalogCapabilities.optional}
              id={(item) => item}
              describe={(item) => item + (app.grants.includes(item) ? " (granted)" : "")}
              value={grant}
              onChange={pickGrant}
            />
          </Row>
          <div className="flex flex-wrap gap-2">
            <Act entry={grantCapability(app.id, grant)}>Grant</Act>
            <Act entry={revokeCapability(app.id, grant)} tone="danger">Revoke</Act>
          </div>
        </>
      )}
    </Group>
  )
}

function InstallControls() {
  const world = useWorld()
  const [chosen, pick] = useState<string | undefined>()
  const available = catalogApps.filter((app) => !world.platform.installed.some((item) => item.slug === app.slug))
  const slug = available.find((app) => app.slug === chosen)?.slug ?? available[0]?.slug

  return (
    <Group title="Install" hint="Installs at once, without the host review the Applications screen runs.">
      <RecordPicker
        label="Catalog app"
        records={available}
        id={(app) => app.slug}
        describe={(app) => app.name}
        value={slug}
        onChange={pick}
      />
      {slug && <Act entry={installApp(slug)}>Install it</Act>}
    </Group>
  )
}

function HostControls() {
  const world = useWorld()
  const dispatch = useAtomSet(dispatchAtom("platform.host"))
  const { host, installation } = world.platform
  const hostState: HostState = !host
    ? "absent"
    : host.offline
    ? "offline"
    : host.inspectionErrors?.length
    ? "degraded"
    : "online"
  const releaseState: ReleaseState = !installation
    ? "unmanaged"
    : installation.pending
    ? "pending"
    : installation.result?.includes("failed")
    ? "failing"
    : installation.scheduled
    ? "scheduled"
    : installation.available
    ? "available"
    : "current"

  return (
    <Group title="Host and release" hint="Offline makes every host request fail with Conflict, as the server does.">
      <Row label="Host">
        <Choice label="Host" value={hostState} options={hostStates} onChange={(next) => dispatch(setHostState(next))} />
      </Row>
      <Row label="Platform release">
        <Choice
          label="Platform release"
          value={releaseState}
          options={releaseStates}
          onChange={(next) => dispatch(setReleaseState(next))}
        />
      </Row>
      {faults.map(([fault, label]) => (
        <Row key={fault} label={label}>
          <Choice
            label={label}
            value={world.platform.faults[fault] ? "on" : "off"}
            options={onOff}
            onChange={(next) => dispatch(setFault(fault, next === "on"))}
          />
        </Row>
      ))}
    </Group>
  )
}

function DomainControls() {
  const world = useWorld()
  const dispatch = useAtomSet(dispatchAtom("platform.domain"))
  const stage = world.platform.host?.domainChange?.stage ?? "none"

  return (
    <Group title="Domain move" hint="Settings shows the move. Each step follows the host's own stage rules.">
      <Row label="Stage">
        <Choice
          label="Domain stage"
          value={stage}
          options={domainStages}
          onChange={(next) => dispatch(setDomainStage(next))}
        />
      </Row>
      <div className="flex flex-wrap gap-2">
        <Act entry={addDomain("example.org")}>Move to example.org</Act>
        <Act entry={stepDomain("check")}>Check DNS and HTTPS</Act>
        <Act entry={stepDomain("approve")}>Approve DNS changes</Act>
        <Act entry={stepDomain("activate")}>Switch</Act>
        <Act entry={stepDomain("confirm")}>Confirm</Act>
        <Act entry={stepDomain("cancel")} tone="danger">Retire the move</Act>
      </div>
    </Group>
  )
}

function MachineControls() {
  const world = useWorld()
  const [chosen, pick] = useState<string | undefined>()
  const machines = world.platform.machines.filter((machine) => !machine.revoked)
  const machine = machines.find((item) => item.id === chosen) ?? machines[0]
  const app = world.platform.installed.find((item) => item.slug !== "tide")?.slug ?? "drive"

  return (
    <Group title="Machines">
      <Act entry={pairMachine(app, "New machine " + (world.platform.machines.length + 1))}>Pair a machine</Act>
      <RecordPicker
        label="Machine"
        records={machines}
        id={(item) => item.id}
        describe={(item) => item.label + (item.online ? "" : " (offline)")}
        value={machine?.id}
        onChange={pick}
      />
      {machine && (
        <div className="flex flex-wrap gap-2">
          <Act entry={setMachineOnline(machine.id, !machine.online)}>
            {machine.online ? "Take offline" : "Bring online"}
          </Act>
          <Act entry={drainMachine(machine.id, !machine.draining)}>
            {machine.draining ? "Return to service" : "Drain"}
          </Act>
          <Act entry={revokeMachine(machine.id)} tone="danger">Revoke</Act>
        </div>
      )}
    </Group>
  )
}

/**
 * The Platform section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function PlatformSection() {
  return (
    <>
      <AppControls />
      <InstallControls />
      <HostControls />
      <DomainControls />
      <MachineControls />
    </>
  )
}
