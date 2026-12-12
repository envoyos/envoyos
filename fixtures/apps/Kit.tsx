/**
 * Both fixture builds render these controls through their own global styles.
 * @stability unstable
 * @since 0.0.1
 */
import { useChoice } from "@envoyos/react/Access"
import { createRuntime, session, useAtomValue, useLive } from "@envoyos/react/Runtime"
import { useUpload } from "@envoyos/react/Uploads"
import { Effect } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"
import { createRoot } from "react-dom/client"

/**
 * Read once during navigation, then mount the same protected query.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const kit = Effect.fnUntraced(function*(app: string, base: URL) {
  const root = createRoot(document.body)
  const access = yield* session(base.href)
  const runtime = createRuntime({ principal: access.actor.id, grantRevision: access.csrf, app })
  const load = runtime.query("profile", () => Effect.succeed(access.actor))
  const profile = load("current")
  const options = { app, baseUrl: base.href, resource: access.actor.kind === "guest" ? "demo" : "settings" }
  const accounts = ["east", "west"].map((target) => ({
    id: target,
    target,
    label: "Personal",
    app,
    environment: "test",
    expires: Date.now() + 60000,
    scopes: ["read"],
    revoked: false
  }))

  yield* profile.preload

  function Screen() {
    const actor = useAtomValue(profile.atom)
    const [revoked, setRevoked] = useState("")
    const choice = useChoice(accounts.map((entry) => ({ ...entry, revoked: entry.id === revoked })))
    const transfer = useUpload({
      base: base.href + "/storage",
      authorization: { csrf: access.csrf },
      slot: app + "-" + access.actor.id
    })
    const file = transfer.progress.id
    const selected = choice.selected

    const [connection, setConnection] = useState("connecting")

    useLive({ ...options, onStatus: setConnection })

    if (!AsyncResult.isSuccess(actor)) return <p>Loading</p>

    return (
      <main data-connection={connection}>
        <h1>{app === "alpha" ? "Feed" : "Folders"}</h1>
        <label>
          Account<select value={selected?.id ?? ""} onChange={(event) => choice.select(event.currentTarget.value)}>
            <option value="">Choose</option>
            {accounts.map((entry) => (
              <option key={entry.id} disabled={entry.id === revoked} value={entry.id}>
                {entry.label} · {entry.target}
              </option>
            ))}
          </select>
        </label>
        {selected && (
          <section>
            <p>
              {selected.app} · {selected.target} · {selected.environment} · {selected.scopes.join(", ")} ·{" "}
              {new Date(selected.expires).toLocaleTimeString()}
            </p>
            <button onClick={() => setRevoked(selected.id)}>Revoke selection</button>
          </section>
        )}
        <label
          className="drop"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault()
            transfer.start(event.dataTransfer.files[0])
          }}
        >
          {app === "alpha" ? "＋ Attach" : "Drop file"}
          <input aria-label="Upload" type="file" onChange={(event) => transfer.start(event.currentTarget.files?.[0])} />
        </label>
        <output data-object={file}>{transfer.progress.phase}</output>
      </main>
    )
  }

  root.render(
    <runtime.Boundary denied={<p>Access revoked</p>}>
      <Screen />
    </runtime.Boundary>
  )
})
