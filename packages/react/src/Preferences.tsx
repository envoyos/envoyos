import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react"
import { apiConnectionAtom } from "@envoyos/client/Atoms"
import { sessionClient, workspaceClient } from "@envoyos/client/Client"
import { Cause, Effect, Option, Schema } from "effect"
import { FetchHttpClient } from "effect/http"
import { Atom } from "effect/reactivity"
import { createContext, type ReactNode, use, useEffect, useMemo, useRef, useState } from "react"
import { useSessionStorage } from "usehooks-ts"
import { installation } from "./Branding.tsx"

type Value = typeof Schema.Json.Type
type Values = Readonly<Record<string, Value>>
type Store = { values: Values; set: (key: string, value: Value) => void }
const Context = createContext<Store | null>(null)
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

const preferences = Atom.family((surface: string) => {
  const load = Atom.make((get) => preferenceRequest(surface, get(apiConnectionAtom))).pipe(Atom.refreshOnWindowFocus)
  const write = Atom.fn<Values>()((patch, get) => preferenceRequest(surface, get(apiConnectionAtom), patch))
  return { load, write }
})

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

function Connected({ children, surface, theme }: Props) {
  const { load, write } = preferences(surface)
  const result = useAtomValue(load)
  const refresh = useAtomRefresh(load)
  const [mutation, submit] = useAtom(write)
  const [pending, queue] = useState<Values>({})
  const [committed, commit] = useState<Values>()
  const sending = useRef<Values | null>(null)
  const [failed, fail] = useState(false)
  const set = useMemo(() => (key: string, value: Value) => queue((old) => ({ ...old, [key]: value })), [])
  useEffect(() => {
    if (result._tag === "Success" && !result.waiting) commit(result.value)
  }, [result])
  useEffect(() => {
    const patch = sending.current
    if (!patch || mutation.waiting || mutation._tag === "Initial") return
    sending.current = null
    if (mutation._tag === "Failure") {
      fail(true)
      return
    }
    commit(mutation.value)
    queue((old) => Object.fromEntries(Object.entries(old).filter(([key, value]) => patch[key] !== value)))
    refresh()
  }, [mutation, refresh])
  useEffect(() => {
    if (sending.current || failed || !Object.keys(pending).length || result._tag !== "Success") return
    sending.current = pending
    submit(() => pending)
  }, [pending, failed, result, submit])
  const error = failed || result._tag === "Failure"
  const reason = result._tag === "Failure" ? Option.getOrUndefined(Cause.findErrorOption(result.cause)) : undefined
  const anonymous = surface === "home" && typeof reason === "object" && "_tag" in reason &&
    reason._tag === "Unauthorized"
  return (
    <Context value={{ values: { ...committed, ...pending }, set }}>
      <Appearance theme={theme} />
      {children}
      {error && !anonymous && (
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
  )
}

/** Mount once inside the authenticated app registry. Previews never contact the API.
 * @stability unstable
 */
export function Preferences(props: Props) {
  return props.preview ? <Preview {...props} /> : <Connected {...props} />
}

/** @stability unstable */
export function usePreference(key: string, fallback: string, format: "text" | "list" | "json" = "text") {
  const store = use(Context)
  if (!store) throw new Error("Missing Preferences provider")
  const { set, values } = store
  const update = useMemo(() => (value: string) => {
    if (format === "list") return set(key, value.split(",").filter(Boolean))
    if (format === "json") return set(key, value ? Schema.decodeSync(Schema.fromJsonString(Schema.Json))(value) : null)
    set(key, value)
  }, [key, set, format])
  const value = values[key]
  const current = format === "list" ?
    Array.isArray(value) && value.every((item) => typeof item === "string") ? value.join(",") : fallback
    : format === "json" ?
    value == null ? fallback : JSON.stringify(value)
    : typeof value === "string"
    ? value
    : fallback
  return [current, update] as const
}
