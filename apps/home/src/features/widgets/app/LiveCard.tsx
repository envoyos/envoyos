/**
 * Keep job results in the current Home grant. Identical tiles share a read and one timer.
 * @stability unstable
 * @since 0.0.1
 */
import { dashboard } from "@envoyos/api/Dashboard"
import * as Connection from "@envoyos/client/Connection"
import * as Endpoint from "@envoyos/client/Endpoint"
import { origins } from "@envoyos/react/Branding"
import { liveSourceAtom } from "@envoyos/react/Live"
import { httpRuntime, useAtomSet, useAtomValue } from "@envoyos/react/Runtime"
import type { InstallationId } from "@envoyos/sdk/Identifiers"
import type { Definition, WidgetInput } from "@envoyos/sdk/Widgets"
import { Button } from "@envoyos/ui/button"
import { Data, Effect, Option } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"

import type { Widget } from "../../home/model/widgets.ts"
import { LayoutView } from "./LayoutView.tsx"

interface Props {
  item: Extract<Widget, { source: "app" }>
  size: string
  settings: Record<string, string>
  preview: boolean
  sample: boolean
  active: boolean
}

class Settings extends Data.Class<Record<string, string>> {}

class Source extends Data.Class<{
  installation: InstallationId
  revision: number
  widget: string
  settings: Record<string, string>
  interval: number
}> {}

type Action = NonNullable<typeof WidgetInput.Type["action"]>

// The registry's live source, which the preview replaces with its own stream.
const hints = httpRuntime.atom((get) =>
  get(liveSourceAtom).subscribe({ app: "system", baseUrl: origins("home").api + "/system", resource: "widget" })
)
  .pipe(Atom.setIdleTTL(0))

// The typed operator client would add every API group to the desktop's landing.
const renderWidget = Endpoint.make(dashboard.endpoints.widget, { baseUrl: "" })

const requests = Atom.family(({ installation, revision, widget, settings }: Source) =>
  Connection.runtime.fn<Action | null>()(Effect.fnUntraced(function*(action: Action | null) {
    const key = crypto.randomUUID()
    const input = { widget, settings, ...(action ? { action } : {}) }

    // Most providers answer within a read or two. Back off for slow ones, so a refresh costs about ten reads.
    for (let delay = 250, waited = 0; waited + delay <= 30000; waited += delay, delay = Math.min(delay * 2, 4000)) {
      const snapshot = yield* renderWidget({ payload: { installation, revision, key, input } })
      if (snapshot) return snapshot.values

      yield* Effect.sleep(delay)
    }

    const snapshot = yield* renderWidget({ payload: { installation, revision, key, input } })
    if (snapshot) return snapshot.values

    return yield* Effect.fail("Widget timed out")
  })).pipe(Atom.setIdleTTL(0))
)

// When each source was last read. A watch starts again whenever the tile scrolls back into view, the tab returns or
// edit mode ends, so the read time outlives it: each start reads only once the source's interval has passed.
const lastReads = new Map<string, number>()

const watches = Atom.family((source: Source) =>
  Atom.make((get) => {
    const query = requests(source)
    const id = source.installation + "/" + source.widget + "/" + JSON.stringify(source.settings)
    let revoked = false
    let queued: ReturnType<typeof setTimeout> | undefined
    let lastRead = lastReads.get(id) ?? 0

    const refresh = () => {
      if (revoked || document.hidden || get.registry.get(query).waiting) return

      lastRead = Date.now()
      lastReads.set(id, lastRead)
      get.registry.set(query, null)
    }
    // A tile with nothing to show reads at once.
    const refreshWhenDue = () => {
      if (Date.now() - lastRead >= source.interval || AsyncResult.isInitial(get.registry.get(query))) refresh()
    }

    // Coalesce bursts without dropping a change that arrived during a read.
    const schedule = () => {
      clearTimeout(queued)
      queued = setTimeout(() => {
        if (get.registry.get(query).waiting) schedule()
        else refresh()
      }, Math.max(500, 3000 - (Date.now() - lastRead)))
    }

    get.subscribe(hints, (result) => {
      if (result._tag !== "Success") return
      const event = result.value
      if ("revoked" in event) {
        revoked = true
        get.setSelf(true)
        return
      }

      if ("refresh" in event ? Date.now() - lastRead >= source.interval : event.id === source.installation) schedule()
    })

    const timer = setInterval(refresh, source.interval)
    document.addEventListener("visibilitychange", refreshWhenDue)
    get.addFinalizer(() => {
      clearTimeout(queued)
      clearInterval(timer)
      document.removeEventListener("visibilitychange", refreshWhenDue)
    })

    refreshWhenDue()

    return false
  }).pipe(Atom.setIdleTTL(0))
)

const idle = Atom.make(false)

function Installed(
  { size, widget, source, origin, active }: {
    size: string
    widget: Definition
    source: Source
    origin: string
    active: boolean
  }
) {
  const query = requests(source)
  const result = useAtomValue(query)
  const load = useAtomSet(query)
  const revoked = useAtomValue(active && source.interval ? watches(source) : idle)

  if (revoked) return <span>Sign in again</span>

  return (
    <>
      {result._tag === "Failure" && (
        <div role="alert" className="flex items-center justify-between gap-1 text-xs">
          Couldn’t update
          {source.interval > 0 && (
            <Button size="sm" variant="secondary" disabled={result.waiting} onClick={() => load(null)}>Retry</Button>
          )}
        </div>
      )}
      <LayoutView
        size={size}
        layout={widget.layout}
        origin={origin}
        active={active && !result.waiting}
        values={Option.getOrUndefined(AsyncResult.value(result))}
        onAction={(id, value) => load({ id, value })}
      />
    </>
  )
}

/** @internal */
export function LiveCard({ item, size, settings, preview, sample, active }: Props) {
  const { widget, origin, installation, revision } = item
  if (widget.kind !== "live") return null

  const options = new Settings(
    Object.fromEntries(
      (widget.settings ?? []).map((
        { id, options }
      ) => [id, options.includes(settings[id]!) ? settings[id]! : options[0]!])
    )
  )

  function body(widget: Definition) {
    if (sample) return <LayoutView size={size} layout={widget.layout} active={false} />
    if (installation && revision !== undefined && (widget.provider || widget.actions?.length)) {
      const source = new Source({
        installation,
        revision,
        widget: widget.id,
        settings: options,
        interval: widget.provider ? (widget.refreshSeconds ?? 300) * 1000 : 0
      })
      return <Installed size={size} source={source} origin={origin} active={active} widget={widget} />
    }
    return <LayoutView size={size} layout={widget.layout} origin={preview ? undefined : origin} active={false} />
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="truncate border-b border-current/10 pb-2 pr-3 text-[13px] font-medium">
        {sample || preview
          ? item.name
          : <a className="hover:underline" href={new URL(widget.path, origin).href}>{item.name}</a>}
      </div>
      {body(widget)}
    </div>
  )
}
