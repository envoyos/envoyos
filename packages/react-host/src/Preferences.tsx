/**
 * Apply a verified display revision and journal pending Home changes per owner.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtom } from "@effect/atom-react"
import { workspaceClient } from "@envoyos/client/Client"
import { apiConnectionAtom, connectionOrigin } from "@envoyos/client/Connection"
import { installation } from "@envoyos/react/Branding"
import { PreferenceContext as Context, usePreference } from "@envoyos/react/Preferences"
import { httpRuntime } from "@envoyos/react/Runtime"
import { Conflict, Unavailable } from "@envoyos/sdk/Errors"
import { Button } from "@envoyos/ui/button"
import { Cause, Effect, Option, Predicate, Schema } from "effect"
import { FetchHttpClient } from "effect/http"
import type { Atom } from "effect/reactivity"
import { createContext, type ReactNode, use, useEffect, useMemo, useRef, useState } from "react"
import { useSessionStorage } from "usehooks-ts"

import { homeChanges } from "./HomeChanges.ts"
import { useLaunch } from "./Launch.tsx"

type Value = typeof Schema.Json.Type
type Values = Readonly<Record<string, Value>>
const documentSchema = Schema.Struct({
  version: Schema.Literal(1),
  values: Schema.Record(Schema.String, Schema.Json)
})

/**
 * Re-read and reapply just the changed keys when another device wins a revision. Fails with `Unavailable` before
 * a live connection carries a session proof. A preview connection sends through its own fetch. Requires an
 * `HttpClient`.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const preferenceRequest = (
  surface: "home" | "console",
  connection: Atom.Type<typeof apiConnectionAtom>,
  patch?: Values,
  initial?: Display
) => {
  const request = exchange(surface, connection, patch, initial)

  return connection?._tag === "Preview"
    ? Effect.provideService(request, FetchHttpClient.Fetch, connection.fetch)
    : request
}

const exchange = Effect.fnUntraced(
  function*(
    surface: "home" | "console",
    connection: Atom.Type<typeof apiConnectionAtom>,
    patch?: Values,
    initial?: Display
  ) {
    const params = { key: "ui." + surface }
    if (!connection || connection._tag === "Live" && !connection.csrf) return yield* new Unavailable()

    const base = connectionOrigin(connection) + "/system"
    const client = workspaceClient(base, connection._tag === "Live" ? connection.csrf : undefined)
    const read = Effect.gen(function*() {
      const record = yield* client.read({ params })
      const current = yield* Schema.decodeUnknownEffect(documentSchema)(record.value)
      return { revision: record.revision, values: current.values }
    })
    if (!patch) return yield* read

    let known = initial
    return yield* Effect.gen(function*() {
      const current = known ?? (yield* read)
      known = undefined
      const saved = yield* client.write({
        params,
        payload: {
          scope: "owner",
          revision: current.revision,
          value: { version: 1, values: { ...current.values, ...patch } }
        }
      })
      return {
        revision: saved.revision,
        values: (yield* Schema.decodeUnknownEffect(documentSchema)(saved.value)).values
      }
    }).pipe(Effect.retry({
      times: 3,
      while: (error) => error instanceof Conflict
    }))
  }
)

export { retainOnOutage } from "./Launch.tsx"

type Display = { revision: number; values: Values }

const scope = createContext("preview")

/** @internal */
export function useHomeScope() {
  return use(scope)
}

type ThemeBinding = (value: string, change: (value: string) => void) => () => void
type Props = { surface: "home" | "console"; children: ReactNode; theme: ThemeBinding; preview: boolean }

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
  const preferences = useMemo(() => ({ values, set }), [values, set])
  return (
    <Context value={preferences}>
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
  const preferences = useMemo(() => ({ values, set }), [values, set])
  return (
    <scope.Provider value="local">
      <Context value={preferences}>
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

function Editor({ children, surface, theme, launch }: Props & {
  launch: NonNullable<ReturnType<typeof useLaunch>>
}) {
  const { session, refresh, refreshing, offline: error } = launch
  const [write] = useState(() =>
    httpRuntime.fn<{ patch: Values; base: Display }>()(({ patch, base }, get) =>
      preferenceRequest(surface, get(apiConnectionAtom), patch, base)
    )
  )
  const [mutation, submit] = useAtom(write)
  const [journal] = useState(() => surface === "home" ? homeChanges(session.actor.id) : undefined)
  const [pending, queue] = useState<Values>(() => journal?.read() ?? {})
  const [committed, commit] = useState(session.display)
  const sending = useRef<Values | null>(null)
  const [failed, fail] = useState(false)
  const [volatile, warn] = useState(false)
  const set = useMemo(() => (key: string, value: Value) => {
    if (journal && !journal.stage(key, value)) warn(true)
    queue((old) => ({ ...old, [key]: value }))
  }, [journal])
  // A new context value re-renders every preference reader, so it changes only with the values.
  const preferences = useMemo(() => ({ values: { ...committed.values, ...pending }, set }), [committed, pending, set])

  useEffect(() => {
    commit((old) => session.display.revision > old.revision ? session.display : old)
  }, [session.display])
  useEffect(() => {
    const patch = sending.current
    if (!patch || mutation.waiting || mutation._tag === "Initial") return
    sending.current = null
    if (mutation._tag === "Failure") {
      const error = Option.getOrUndefined(Cause.findErrorOption(mutation.cause))
      if (Predicate.isTagged(error, "Unauthorized")) refresh()
      fail(true)
      return
    }
    commit((old) => mutation.value.revision > old.revision ? mutation.value : old)
    journal?.acknowledge(patch)
    queue((old) => Object.fromEntries(Object.entries(old).filter(([key, value]) => patch[key] !== value)))
  }, [mutation, journal, refresh])
  useEffect(() => {
    if (sending.current || failed || error || refreshing || !Object.keys(pending).length) return
    sending.current = pending
    submit({ patch: pending, base: committed })
  }, [pending, failed, error, committed, refreshing, submit])
  return (
    <scope.Provider value={session.actor.id}>
      <Context value={preferences}>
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
            <Button
              variant="link"
              className="underline"
              onClick={() => {
                fail(false)
                refresh()
              }}
            >
              Retry
            </Button>
          </div>
        )}
      </Context>
    </scope.Provider>
  )
}

/**
 * Mount once inside the authenticated app registry. Previews never contact the API.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Preferences(props: Props) {
  const launch = useLaunch()
  if (props.preview) return <Preview {...props} />
  return launch ? <Editor {...props} launch={launch} /> : <LocalHome {...props} />
}

export { usePreference }
