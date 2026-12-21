/**
 * A registry per authenticated operator or isolated local scenario.
 * @stability unstable
 * @since 0.0.1
 */
import type { SystemBootstrap } from "@envoyos/api/Bootstrap"
import { apiConnectionAtom } from "@envoyos/client/Atoms"
import type { HostStatus } from "@envoyos/protocol/Agent"
import type { ConfigurationRequest, HostProviders } from "@envoyos/protocol/HostProviders"
import { createRuntime } from "@envoyos/react/Runtime"
import { Cause, Data, Effect } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"

import { inspect } from "../atoms/details.ts"
import type { Operation } from "../atoms/operation.ts"
import { queries } from "../atoms/pages.ts"
import { previewSourceAtom } from "../atoms/preview.ts"
import type {
  flowInput,
  flows,
  registrations,
  toolPackages,
  toolSchema
} from "../features/connections/atoms/connections.ts"
import type { SearchModelSource } from "../features/data/atoms/searchModels.ts"
import type { DomainPreview } from "../features/settings/model/domain.ts"
import type { Change } from "./recordActions.ts"
import type { Entry, View } from "./records.ts"
import { listView, unreadView } from "./routeView.ts"

class RouteKey extends Data.Class<View> {}

const tracked = new Set<PropertyKey>(["get", "result", "resultOnce", "once"])

// Every method runs on the real context, so finalizers and dependencies stay with the projection's build.
function trackReads(get: Atom.AtomContext, reads: Set<Atom.Atom<any>>): Atom.AtomContext {
  return new Proxy(get, {
    apply: (_target, _this, [atom]: [Atom.Atom<unknown>]) => {
      reads.add(atom)
      return get(atom)
    },
    get: (_target, key) => {
      const value = Reflect.get(get, key)
      if (typeof value !== "function") return value
      if (!tracked.has(key)) return value.bind(get)

      return (atom: Atom.Atom<unknown>, ...rest: Array<unknown>) => {
        reads.add(atom)
        return value.call(get, atom, ...rest)
      }
    }
  })
}

interface Source {
  toolPreview?: {
    flows: typeof flows
    releases: typeof toolPackages
    input: typeof flowInput
    schema: typeof toolSchema
    registrations: typeof registrations
  }
  settingsPreview?: {
    connected: boolean
    domain: DomainPreview
    current: typeof HostProviders.Type
    apply: (request: typeof ConfigurationRequest.Type) => typeof HostProviders.Type | undefined
  }
  searchPreview?: SearchModelSource
  hostPreview?: () => typeof HostStatus.Type
  list: (view: View, get: Atom.AtomContext) => Effect.Effect<ReadonlyArray<Entry>, unknown>
  detail: (view: View, get: Atom.AtomContext) => Effect.Effect<ReadonlyArray<Entry>, unknown>
  write: (action: Change["action"]) => Operation
  connection?: { origin: string; csrf: string }
}

const idleAtom = Atom.make(AsyncResult.success<ReadonlyArray<Entry>>([]))

/**
 * Keep preview state and authenticated queries in separate registries.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function bind(principal: string, grantRevision: string, source: Source) {
  const runtime = createRuntime({ app: "system", principal, grantRevision })
  const { registry } = runtime

  if (source.connection) registry.set(apiConnectionAtom, { ...source.connection, onUnauthorized: runtime.revoke })
  else registry.set(previewSourceAtom, source)

  function collection(resource: string, read: Source["list"]) {
    const family = Atom.family((view: View) => {
      // A projection reads endpoint atoms through `get`, and refreshing the projection alone would reuse their
      // cached results. Refresh the read-only atoms the last build read, so Refresh and Retry refetch only this
      // page's endpoints. Writable atoms hold local state, which a refresh would reset.
      const reads = new Set<Atom.Atom<any>>()
      const projection = Atom.make((get) => {
        reads.clear()

        return read(view, source.connection ? trackReads(get, reads) : get)
      })

      return Atom.readable((get) => get(projection), (refresh) => {
        for (const atom of reads) {
          if (!Atom.isWritable(atom)) refresh(atom)
        }
        refresh(projection)
      })
    })

    return (view: View) => {
      const atom = family(new RouteKey(view))

      return {
        registry,
        atom,
        app: "system",
        resource,
        invalidate() {
          registry.refresh(atom)
        }
      }
    }
  }

  const commandAtom = Atom.family((action: Change["action"]) => {
    const write = source.write(action)

    return Atom.fn<Omit<Change, "action">>()((input, get) =>
      write({ ...input, params: { id: String(input.row.id) } }, get)
    ).pipe(Atom.setIdleTTL(0))
  })

  const list = collection("pages", source.list)

  // The dialog can close or switch messages before a receipt finishes.
  const readReceipt = Atom.family((id: string) =>
    Atom.fn<View>()((view, get) =>
      source.write("read")({ row: { id }, params: { id }, key: crypto.randomUUID(), value: "" }, get).pipe(
        Effect.tap(() => Effect.sync(() => {
          if (source.connection) return

          list(listView(view)).invalidate()
          list(unreadView).invalidate()
        }))
      )
    ).pipe(Atom.setIdleTTL("30 seconds"))
  )

  function command(action: Change["action"]) {
    return { registry, atom: commandAtom(action) }
  }

  return {
    runtime,
    command,
    readReceipt: (id: string) => ({ registry, atom: readReceipt(id) }),
    origin: source.connection?.origin,
    preview: !source.connection,
    toolPreview: source.toolPreview,
    settingsPreview: source.settingsPreview,
    searchPreview: source.searchPreview,
    hostPreview: source.hostPreview,
    list,
    detail: collection("details", source.detail),
    // The shell reads this on routes that own their data, so it subscribes to no page projection.
    idle: {
      registry,
      atom: idleAtom,
      app: "system",
      resource: "idle",
      invalidate() {}
    }
  }
}

/**
 * Bind endpoint atoms only after the owner session is verified.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function connect(origin: string, { actor, csrf, revision }: SystemBootstrap) {
  return bind(actor.id, revision, {
    connection: { origin, csrf },
    list: (view, get) => queries[view.page]?.(view, get) ?? Effect.succeed([]),
    detail: inspect,
    write: (action) => (input, get) =>
      Effect.tryPromise(() => import("../atoms/commands.ts")).pipe(
        Effect.flatMap(({ commands }) => {
          const operation = commands[action]

          // A feature that owns its writes never routes them here, so a missing action is a Console bug.
          return operation
            ? operation(input, get)
            : Effect.die(new Cause.IllegalArgumentError("No shared operation for " + action))
        })
      )
  })
}
