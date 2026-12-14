import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react"
import { apiConnectionAtom } from "@envoyos/client/Atoms"
import { sessionClient, workspaceClient } from "@envoyos/client/Client"
import { installation } from "@envoyos/react/Branding"
import { PreferenceContext as Context, usePreference } from "@envoyos/react/Preferences"
import { Cause, Effect, Option, Predicate, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientError } from "effect/http"
import { AsyncResult, Atom } from "effect/reactivity"
import { createContext, type ReactNode, use, useEffect, useMemo, useRef, useState } from "react"
import { useSessionStorage } from "usehooks-ts"

import { homeChanges } from "./HomeChanges.ts"

type Value = typeof Schema.Json.Type
type Values = Readonly<Record<string, Value>>
const documentSchema = Schema.Struct({
  version: Schema.Literal(1),
  values: Schema.Record(Schema.String, Schema.Json)
})

/** Re-read and reapply just the changed keys when another device wins a revision.
 * @stability unstable
 */
export const preferenceRequest = Effect.fnUntraced(
  function*(surface: string, connection: Atom.Type<typeof apiConnectionAtom>, patch?: Values) {
    const app = surface === "console" || surface === "home" ? "system" : surface
    const params = { key: "ui." + surface }
    if (!connection) return yield* Effect.fail("Disconnected")
    const base = connection.origin + "/" + app
    const csrf = connection.csrf ?? (yield* (yield* sessionClient(base)).session()).csrf
    const client = yield* workspaceClient(base, csrf)
    const record = yield* client.read({ params })
    const current = yield* Schema.decodeUnknownEffect(documentSchema)(record.value)
    if (!patch) return current.values
    const saved = yield* client.write({
      params,
      payload: {
        scope: app === "system" ? "owner" : "application",
        revision: record.revision,
        value: { version: 1, values: { ...current.values, ...patch } }
      }
    })
    return (yield* Schema.decodeUnknownEffect(documentSchema)(saved.value)).values
  },
  Effect.retry({
    times: 3,
    while: (error) => typeof error === "object" && "_tag" in error && error._tag === "Conflict"
  }),
  Effect.provide(FetchHttpClient.layer)
)

/**
 * Retain reads only across transport outages. A policy or session failure breaks the
 * chain, even if the next attempt also fails before reaching the server.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function retainOnOutage<A, E>(source: Atom.Atom<AsyncResult.AsyncResult<A, E>>) {
  return Atom.transform(source, (get, atom) => {
    const result = get(atom)
    if (result._tag !== "Failure") return result
    const error = Option.getOrUndefined(Cause.findErrorOption(result.cause))
    // HttpApiClient reports undeclared gateway statuses as response decoding failures.
    const transient = HttpClient.isTransientError(error) ||
      (HttpClientError.isHttpClientError(error) && error.response && HttpClient.isTransientResponse(error.response)) ||
      Predicate.isTagged(error, "Unavailable") ||
      Predicate.isTagged(error, "RateLimited")
    return AsyncResult.failureWithPrevious(result.cause, {
      previous: transient ? get.self<AsyncResult.AsyncResult<A, E>>() : Option.none(),
      waiting: result.waiting
    })
  })
}

const preferences = Atom.family((surface: string) =>
  Atom.make((get) =>
    Effect.gen(function*() {
      const connection = get(apiConnectionAtom)
      if (surface === "home" && connection) {
        const session = yield* (yield* sessionClient(connection.origin + "/system")).session()
        const values = yield* preferenceRequest(surface, { ...connection, csrf: session.csrf })
        return { values, owner: session.actor.id, csrf: session.csrf }
      }
      const values = yield* preferenceRequest(surface, connection)
      return { values, owner: undefined, csrf: undefined }
    }).pipe(Effect.provide(FetchHttpClient.layer))
  ).pipe(Atom.refreshOnWindowFocus, retainOnOutage)
)

const scope = createContext("preview")

/** @internal */
export function useHomeScope() {
  return use(scope)
}

type ThemeBinding = (value: string, change: (value: string) => void) => () => void
type Props = { surface: string; children: ReactNode; theme: ThemeBinding; preview: boolean }

function Appearance({ theme }: { theme: ThemeBinding }) {
  const [value, set] = usePreference("theme", installation?.theme ?? "system")
  const [accent] = usePreference("accent", "blue")
  useEffect(() => theme(value, set), [value, set, theme])
  useEffect(() => {
    document.documentElement.dataset.accent = accent
  }, [accent])
  return null
}

function Preview({ children, surface, theme }: Props) {
  const [values, update] = useSessionStorage<Values>("workspace.preview." + surface, {})
  const set = useMemo(() => (key: string, value: Value) => update((old) => ({ ...old, [key]: value })), [update])
  return (
    <Context value={{ values, set }}>
      <Appearance theme={theme} />
      {children}
    </Context>
  )
}

function LocalHome({ children, theme }: Props) {
  const [storage] = useState(() => homeChanges("local"))
  const [values, update] = useState(storage.read)
  const [failed, fail] = useState(false)
  const set = useMemo(() => (key: string, value: Value) => {
    if (!storage.stage(key, value)) fail(true)
    update((old) => ({ ...old, [key]: value }))
  }, [storage])
  return (
    <scope.Provider value="local">
      <Context value={{ values, set }}>
        <Appearance theme={theme} />
        {children}
        {failed && (
          <p
            role="alert"
            className="fixed bottom-4 left-4 z-50 rounded-xl bg-popover px-3 py-2 text-xs text-fg shadow-menu"
          >
            Couldn’t save this desktop. Free up space or allow browser storage.
          </p>
        )}
      </Context>
    </scope.Provider>
  )
}

function Connected(props: Props) {
  const load = preferences(props.surface)
  const result = useAtomValue(load)
  const refresh = useAtomRefresh(load)

  const loaded = Option.getOrUndefined(AsyncResult.value(result))
  if (props.surface === "home" && result._tag !== "Success" && !loaded) {
    if (result._tag === "Initial") {
      // The static shell remains on screen until React mounts the restored desktop.
      return typeof document !== "undefined" && document.querySelector("[data-launch]") ?
        null :
        <main role="status" className="grid min-h-dvh place-items-center">Opening Home…</main>
    }

    const reason = Option.getOrUndefined(Cause.findErrorOption(result.cause))
    if (Predicate.isTagged(reason, "Unauthorized")) {
      return <LocalHome {...props} />
    }

    return (
      <main className="grid min-h-dvh place-content-center gap-3 text-center">
        <p role="alert">Couldn’t load your desktop.</p>
        <button className="underline" onClick={refresh}>Retry</button>
      </main>
    )
  }
  return (
    <Editor
      key={loaded?.owner ?? props.surface}
      {...props}
      loaded={loaded}
      refreshing={result.waiting}
      refresh={refresh}
      error={result._tag === "Failure"}
    />
  )
}

type Loaded = { values: Values; owner: string | undefined; csrf: string | undefined }

function Editor({ children, surface, theme, loaded, refresh, refreshing, error }: Props & {
  loaded: Loaded | undefined
  refreshing: boolean
  refresh: () => void
  error: boolean
}) {
  const [write] = useState(() => Atom.fn<{ patch: Values; csrf: string | undefined }>()(({ patch, csrf }, get) => {
    const connection = get(apiConnectionAtom)
    return preferenceRequest(surface, connection && csrf ? { ...connection, csrf } : connection, patch)
  }))
  const [mutation, submit] = useAtom(write)
  const [journal] = useState(() => loaded?.owner ? homeChanges(loaded.owner) : undefined)
  const [pending, queue] = useState<Values>(() => journal?.read() ?? {})
  const [committed, commit] = useState<Values>(loaded?.values ?? {})
  const sending = useRef<Values | null>(null)
  const [failed, fail] = useState(false)
  const [volatile, warn] = useState(false)
  const set = useMemo(() => (key: string, value: Value) => {
    if (journal && !journal.stage(key, value)) warn(true)
    queue((old) => ({ ...old, [key]: value }))
  }, [journal])

  useEffect(() => {
    if (loaded) commit(loaded.values)
  }, [loaded])
  useEffect(() => {
    const patch = sending.current
    if (!patch || mutation.waiting || mutation._tag === "Initial") return
    sending.current = null
    if (mutation._tag === "Failure") {
      fail(true)
      return
    }
    commit(mutation.value)
    journal?.acknowledge(patch)
    queue((old) => Object.fromEntries(Object.entries(old).filter(([key, value]) => patch[key] !== value)))
    refresh()
  }, [mutation, refresh, journal])
  useEffect(() => {
    if (sending.current || failed || error || refreshing || !Object.keys(pending).length || !loaded) return
    sending.current = pending
    submit({ patch: pending, csrf: loaded.csrf })
  }, [pending, failed, error, loaded, refreshing, submit])
  return (
    <scope.Provider value={loaded?.owner ?? surface}>
      <Context value={{ values: { ...committed, ...pending }, set }}>
        <Appearance theme={theme} />
        {children}
        {volatile && !!Object.keys(pending).length && !failed && (
          <p
            role="status"
            className="fixed bottom-4 left-4 z-50 rounded-xl bg-popover px-4 py-3 text-sm text-fg shadow-menu"
          >
            Saving changes. Keep this tab open.
          </p>
        )}
        {(error || failed) && (
          <div
            role="alert"
            className="fixed bottom-4 left-4 z-50 rounded-xl bg-popover px-4 py-3 text-sm text-fg shadow-menu"
          >
            {failed ? "Couldn’t save preferences." : "Couldn’t load preferences."}{" "}
            <button
              className="underline"
              onClick={() => {
                fail(false)
                refresh()
              }}
            >
              Retry
            </button>
          </div>
        )}
      </Context>
    </scope.Provider>
  )
}

/** Mount once inside the authenticated app registry. Previews never contact the API.
 * @stability unstable
 */
export function Preferences(props: Props) {
  return props.preview ? <Preview {...props} /> : <Connected {...props} />
}

export { usePreference }
