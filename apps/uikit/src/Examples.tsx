/**
 * Each interactive example owns local disposable state.
 * @stability unstable
 * @since 0.0.1
 */
import { useRef, useState } from "react"

import { Actions, CopyValue, Toggle } from "@envoyos/ui/Actions"
import { Activity } from "@envoyos/ui/Activity"
import { Button, Input } from "@envoyos/ui/Controls"
import { Launcher } from "@envoyos/ui/Launcher"
import { Retry } from "@envoyos/ui/Retry"
import { Status } from "@envoyos/ui/Status"

function Workflow() {
  const [retry, setRetry] = useState(false)
  const id = "run_01972442-732f-7231-82af-104a4c70ed00"

  return (
    <>
      <h2>Archive · Example</h2>
      <small>12 Dec 2026 · 09:14 UTC</small>
      <CopyValue value={id} label="Copy ID" />
      {retry ? <p role="status">Queued</p> : (
        <>
          <p role="alert">Failed · Storage unavailable</p>
          <Retry id={id} onRetry={() => setRetry(true)} />
        </>
      )}
    </>
  )
}

function Controls() {
  const [count, setCount] = useState(0)
  const [enabled, setEnabled] = useState(true)

  return (
    <>
      <label>
        Name<Input placeholder="Workspace" />
      </label>
      <Toggle label="Show progress" checked={enabled} onChange={setEnabled} />
      <div className="actions">
        <Button variant="primary" disabled={count === 10} onClick={() => setCount(count + 1)}>Add</Button>
        <Button onClick={() => setCount(0)}>Reset</Button>
        <Button variant="danger" disabled={!count} onClick={() => setCount(count - 1)}>Remove</Button>
      </div>
      {enabled && (
        <p>
          <progress value={count} max="10" aria-label="Items" /> {count} / 10
        </p>
      )}
    </>
  )
}

function Navigation() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [selection, setSelection] = useState("Newest")

  return (
    <div className="actions">
      <Button onClick={() => dialog.current?.showModal()}>Open palette</Button>
      <Actions
        label={selection}
        items={["Newest", "Oldest", "Name"].map((label) => ({ label, run: () => setSelection(label) }))}
      />
      <Launcher dialog={dialog} entries={Object.keys(examples).map((name) => ({ name, href: "/" + name }))} />
    </div>
  )
}

function States() {
  const states = [
    "Loading",
    "Empty",
    "Partial results",
    "Request rejected",
    "Offline",
    "Access revoked",
    "Stale results",
    "Zuletzt erfolgreich synchronisiert vor achtundvierzig Stunden"
  ]
  const [state, setState] = useState(states[0]!)

  return (
    <>
      <label>
        Result{" "}
        <select value={state} onChange={(event) => setState(event.currentTarget.value)}>
          {states.map((label) => <option key={label}>{label}</option>)}
        </select>
      </label>
      <Status value={state} />
    </>
  )
}

const samples = ["Mon", "Tue", "Wed", "Thu", "Fri"].map((label, index) => ({
  label,
  value: [15, 27, 18, 39, 26][index]!
}))

/**
 * Catalog routes and their public import paths.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const examples = {
  Controls: { component: Controls, source: "Controls", name: "Button, Input" },
  Navigation: { component: Navigation, source: "Launcher", name: "Launcher" },
  States: { component: States, source: "Status", name: "Status" },
  Activity: {
    component: () => <Activity samples={samples} title="Completed runs" />,
    source: "Activity",
    name: "Activity"
  },
  Workflow: { component: Workflow, source: "Retry", name: "Retry" }
}
