/**
 * Both fixture builds render these controls through their own global styles.
 * @stability unstable
 * @since 0.0.1
 */
import { makeClient } from "@envoyos/fixture-contract/Client"
import { useUpload } from "@envoyos/react-host/Uploads"
import { useChoice } from "@envoyos/react/Access"
import { useLive } from "@envoyos/react/Live"
import { QueryResult, useMutation, useQuery } from "@envoyos/react/Requests"
import { createRuntime } from "@envoyos/react/Runtime"
import { session } from "@envoyos/sdk/Client"
import { Effect } from "effect"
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
  // The app session carries no grant revision, and the page builds one runtime per load, so one fixed revision is
  // exact. The CSRF proof is no revision: it rotates without a grant change and must not key the cache.
  const runtime = createRuntime({ principal: access.actor.id, grantRevision: "page", app })
  const load = runtime.query("profile", () => Effect.succeed(access.actor))
  const profile = load("current")
  const echo = runtime.mutation((message: string) =>
    makeClient(base).pipe(Effect.flatMap((client) => client.echo({ payload: { message } })))
  )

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
    const { result } = useQuery(profile)
    const check = useMutation(echo)

    const [revoked, setRevoked] = useState("")
    const choice = useChoice(accounts.map((entry) => ({ ...entry, revoked: entry.id === revoked })))
    const transfer = useUpload({
      base: base.href + "/storage",
      authorization: { csrf: access.csrf },
      slot: app + "-" + access.actor.id
    })
    const file = transfer.progress.id
    const selected = choice.selected

    const connection = useLive(options)

    return (
      <QueryResult result={result} pending={<p>Loading</p>} failure={() => <p>Profile unavailable</p>}>
        {(actor) => (
          <main data-connection={connection} data-actor={actor.kind}>
            <h1>{app === "alpha" ? "Feed" : "Folders"}</h1>
            <button disabled={check.result.waiting} onClick={() => check.submit(app)}>Check API</button>
            <QueryResult result={check.result} pending={null} failure={() => <p>Check failed</p>}>
              {({ message }) => <p>Connected to {message}</p>}
            </QueryResult>
            <label>
              Account<select value={selected?.id ?? ""} onChange={(event) => choice.select(event.currentTarget.value)}>
                <option value="">Choose</option>
                {accounts.map((entry) => (
                  <option key={entry.id} disabled={entry.id === revoked} value={entry.id}>
                    {entry.label} ({entry.target})
                  </option>
                ))}
              </select>
            </label>
            {selected && (
              <section>
                <p>
                  {selected.app} for {selected.target} ({selected.environment}). Grants {selected.scopes.join(", ")}
                  {" "}
                  until {new Date(selected.expires).toLocaleTimeString()}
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
              <input
                aria-label="Upload"
                type="file"
                onChange={(event) => transfer.start(event.currentTarget.files?.[0])}
              />
            </label>
            <output data-object={file}>{transfer.progress.phase}</output>
          </main>
        )}
      </QueryResult>
    )
  }

  root.render(
    <runtime.Boundary denied={<p>Access revoked</p>}>
      <Screen />
    </runtime.Boundary>
  )
})
