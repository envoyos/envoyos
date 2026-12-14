/**
 * Offline Journal, device controls and portable archives.
 * @stability unstable
 * @since 0.0.1
 */

/** @internal */
export const replicaFiles = {
  "web/src/features/entries/components/Tools.tsx":
    `import { QueryResult, useMutation, useQuery } from "@envoyos/react/Requests"
import { useState } from "react"

import { Button } from "../../../components/Button.tsx"
import { session } from "../../../providers/runtime.ts"
import { backup, devices, inspect, restore, revoke } from "../atoms/files.ts"
import { Links } from "./Links.tsx"

export function Tools({ current }: { current: string }) {
  const archive = useMutation(backup)
  const check = useMutation(inspect)
  const apply = useMutation(restore)
  const connected = useQuery(devices)
  const remove = useMutation(revoke)
  const [message, setMessage] = useState("")
  const [done, finish] = useState(false)
  const busy = apply.result.waiting || check.result.waiting
  const proposal = check.result._tag === "Success" && !done ? check.result.value : undefined

  return (
    <section className="my-5 space-y-4 rounded-xl border border-stone-500/25 p-5 text-sm">
      <h2 className="font-medium">Private archive</h2>
      <p className="opacity-75">Includes synced entries and their files. Keep the downloaded JSON private.</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" disabled={archive.result.waiting} onClick={() => archive.submit(undefined)}>
          Export JSON
        </Button>
        <label className="relative cursor-pointer rounded-full px-4 py-2 hover:bg-stone-500/10 focus-within:ring">
          Check an archive
          <input
            type="file"
            accept=".json"
            className="sr-only"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) {
                finish(false)
                setMessage("")
                check.submit(file)
              }
              event.target.value = ""
            }}
          />
        </label>
      </div>
      {proposal && (
        <div className="space-y-2">
          <p>{proposal.report.records.length} entries · {proposal.archive.manifest.objects.length} files</p>
          {proposal.report.conflicts.length ?
            (
              <ul role="alert">
                {proposal.report.conflicts.map((item, index) => <li className="break-all" key={index}>{item}</li>)}
              </ul>
            ) :
            (
              <Button
                disabled={busy}
                onClick={() =>
                  apply.submitExit({ archive: proposal.archive, review: proposal.report.review }).then((exit) => {
                    if (exit._tag === "Success") {
                      finish(true)
                      setMessage("Archive imported.")
                    } else setMessage("Import failed. Check the archive again.")
                  })}
              >
                Import as new entries
              </Button>
            )}
        </div>
      )}
      {check.result._tag === "Failure" && <p role="alert">Invalid or damaged archive. Nothing was imported.</p>}
      {archive.result._tag === "Failure" && <p role="alert">Export failed. Check file access and retry.</p>}
      <p role="status">{message}</p>
      {session && <Links />}
      <h2 className="border-t border-stone-500/25 pt-4 font-medium">Sync devices</h2>
      <p className="opacity-75">
        Stopping sync cannot erase downloaded copies. Revoke the login too if a device is lost.
      </p>
      <QueryResult
        result={connected.result}
        pending={<p>Checking devices…</p>}
        failure={() => <p>Devices unavailable.</p>}
      >
        {(rows) => (
          <ul>
            {rows.map(({ device, checkpoint, revoked }) => (
              <li className="flex items-center justify-between gap-2 py-1" key={device}>
                <span>{device === current ? "This browser" : device.slice(0, 8)} · revision {checkpoint}</span>
                {revoked ?
                  "Stopped" :
                  device !== current && (
                    <Button variant="ghost" disabled={remove.result.waiting} onClick={() => remove.submit(device)}>
                      Stop sync
                    </Button>
                  )}
              </li>
            ))}
          </ul>
        )}
      </QueryResult>
      {remove.result._tag === "Failure" && <p role="alert">Couldn’t stop sync. Try again.</p>}
    </section>
  )
}
`,
  "web/src/features/entries/components/Pending.tsx": `import { useMutation } from "@envoyos/react/Requests"
import type { Document, Mutation } from "@envoyos/sdk/Sync"
import { Schema } from "effect"

import { Body } from "../../../../../shared/Api.ts"
import { Button } from "../../../components/Button.tsx"
import { resolve } from "../atoms/entries.ts"

function Version({ value }: { value: typeof Mutation.Type.value }) {
  if (value === null) return <p className="italic opacity-70">Deleted</p>
  const entry = Schema.decodeUnknownSync(Body)(value)
  return (
    <>
      <h3 className="mt-1 font-serif text-xl wrap-anywhere">{entry.title}</h3>
      <p className="max-h-60 overflow-auto whitespace-pre-wrap wrap-anywhere">{entry.content}</p>
      {entry.attachment && <p className="mt-1 text-xs">{entry.attachment.name}</p>}
    </>
  )
}

export function Pending({ edit, current, conflict }: {
  edit: typeof Mutation.Type
  current: typeof Document.Type | undefined
  conflict: boolean
}) {
  const choose = useMutation(resolve)
  return (
    <section className="my-4 space-y-3 rounded-xl border border-stone-500/30 p-5 text-sm">
      <h2 className="font-medium">
        {conflict ? "Choose which version to keep" : "Saved on this device · waiting to sync"}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <span className="text-xs opacity-70">This browser</span>
          <Version value={edit.value} />
        </div>
        {conflict && (
          <div>
            <span className="text-xs opacity-70">Server</span>
            <Version value={current?.value ?? null} />
          </div>
        )}
      </div>
      {conflict && (
        <div className="flex flex-wrap gap-2">
          {(["local", "remote"] as const).map((choice) => (
            <Button
              key={choice}
              disabled={choose.result.waiting}
              variant="ghost"
              onClick={() => choose.submit({ choice, operation: edit.operation, revision: current?.revision ?? 0 })}
            >
              {choice === "local" ? "Keep browser version" : "Keep server version"}
            </Button>
          ))}
        </div>
      )}
      {choose.result._tag === "Failure" && <p role="alert">The entry changed. Sync and check both versions again.</p>}
    </section>
  )
}
`,
  "web/src/features/entries/atoms/entries.ts": `import { replica } from "@envoyos/react/Sync"
import { Clock, Effect, Schema } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { application } from "../../../../../app.ts"
import { Api, Body, type Draft, type Entry } from "../../../../../shared/Api.ts"
import { preview } from "../../../preview/install.ts"
import { runtime, session } from "../../../providers/runtime.ts"

export const api = HttpApiClient.make(Api, {
  baseUrl: location.origin,
  transformClient: (client) =>
    session
      ? HttpClient.mapRequest(client, HttpClientRequest.setHeader("x-csrf", session.csrf))
      : client
})

const local = replica({
  application: application.id,
  installation: session?.installation ?? "development",
  principal: session?.actor.id ?? "local",
  stream: "entry"
})

const read = Effect.gen(function*() {
  if (preview) return { items: yield* preview.list(), state: undefined, offline: false }
  const { entries } = yield* api
  if (session?.actor.kind === "guest") return { items: yield* entries.list(), state: undefined, offline: false }

  const result = yield* local.synchronize({
    pull: (payload) => entries.pull({ payload }),
    push: (payload) => entries.push({ payload })
  }).pipe(Effect.result)
  if (
    result._tag === "Failure" &&
    (result.failure._tag !== "HttpClientError" || result.failure.reason._tag !== "TransportError")
  ) {
    return yield* Effect.fail(result.failure)
  }
  const state = result._tag === "Failure" ? yield* local.read : result.success
  const items: Entry[] = []
  for (const { id, revision, value } of state.documents) {
    if (value !== null && !state.pending.some((edit) => edit.id === id)) {
      items.push({ id, revision, ...yield* Schema.decodeUnknownEffect(Body)(value) })
    }
  }
  items.sort((a, b) => b.updatedAt - a.updatedAt)
  return { items, state, offline: result._tag === "Failure" }
})

export const entries = runtime.query("entries", () => read)("all")

export const save = runtime.mutation(
  Effect.fn("Journal.save")(function*({ draft, entry, attachment }: {
    draft: typeof Draft.Type
    entry: Entry | undefined
    attachment: Entry["attachment"]
  }) {
    if (preview) {
      yield* preview.save(draft, entry?.id)
      return
    }
    yield* local.queue({
      id: entry?.id ?? crypto.randomUUID(),
      base: entry?.revision ?? 0,
      value: { ...draft, attachment, updatedAt: yield* Clock.currentTimeMillis }
    })
  }),
  [entries]
)

export const remove = runtime.mutation(
  Effect.fn("Journal.remove")(function*(entry: Entry) {
    if (preview) {
      yield* preview.remove(entry.id)
      return
    }
    yield* local.queue({ id: entry.id, base: entry.revision, value: null })
  }),
  [entries]
)

export const resolve = runtime.mutation(
  ({ operation, revision, choice }: { operation: string; revision: number; choice: "local" | "remote" }) =>
    local.resolve(operation, revision, choice),
  [entries]
)
`,
  "web/src/features/entries/atoms/files.ts": `import { Archive } from "@envoyos/sdk/Portability"
import { Effect, Schema } from "effect"
import type { Transfer } from "../../../../../shared/Api.ts"
import { runtime } from "../../../providers/runtime.ts"
import { api, entries } from "./entries.ts"

const download = (name: string, blob: Blob) => {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export const upload = runtime.mutation(
  Effect.fn("Journal.attach")(function*(file: File) {
    const bytes = yield* Effect.tryPromise(() => file.bytes())
    return yield* (yield* api).entries.upload({
      payload: {
        key: crypto.randomUUID(),
        name: file.name,
        mediaType: file.type || "application/octet-stream",
        base64: btoa(Array.from(bytes, (value) => String.fromCharCode(value)).join(""))
      }
    })
  })
)

export const attachment = runtime.mutation(
  Effect.fn("Journal.download")(function*(id: string) {
    const file = yield* (yield* api).entries.download({ params: { id } })
    download(
      file.name,
      new Blob([Uint8Array.from(atob(file.base64), (char) => char.charCodeAt(0))], { type: "application/octet-stream" })
    )
  })
)

export const backup = runtime.mutation(
  Effect.fn("Journal.backup")(function*(_: void) {
    const archive = yield* (yield* api).entries.backup()
    download("journal.json", new Blob([JSON.stringify(archive)], { type: "application/json" }))
  })
)

export const inspect = runtime.mutation(
  Effect.fn("Journal.inspect")(function*(file: File) {
    const text = yield* Effect.tryPromise(() => file.text())
    const archive = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Archive))(text, {
      onExcessProperty: "error"
    })
    const report = yield* (yield* api).entries.restore({ payload: { archive, review: null } })
    return { report, archive }
  })
)

export const restore = runtime.mutation(
  Effect.fn("Journal.restore")(function*(payload: typeof Transfer.Type) {
    return yield* (yield* api).entries.restore({ payload })
  }),
  [entries]
)

export const devices = runtime.query("devices", () => api.pipe(Effect.flatMap((client) => client.entries.devices())))(
  "all"
)
export const revoke = runtime.mutation(
  Effect.fn("Journal.revoke")(function*(id: string) {
    yield* (yield* api).entries.revoke({ params: { id } })
  }),
  [devices]
)
`
}
