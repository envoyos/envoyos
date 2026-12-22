/**
 * Reduce an exception to a built-in category and same-origin asset coordinates.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { ErrorType, type Observation, ScriptLocation as assetLocation } from "@envoyos/protocol/BrowserTelemetry"
import { Schema } from "effect"

const known = Schema.is(ErrorType)

const valid = Schema.is(assetLocation)

const coordinate = (url: string, line: number, column: number) => {
  const source = URL.parse(url)

  if (source?.origin !== location.origin || source.search || source.hash) return undefined

  const file = source.pathname.match(/^\/assets\/([\w-]+\.js)$/)?.[1]
  const frame = { file, line, column }

  return valid(frame) ? frame : undefined
}

const frame = (error: unknown) => {
  if (!(error instanceof Error)) return undefined

  for (const line of error.stack?.split("\n").slice(1, 20) ?? []) {
    const match = /(https?:\/\/[^\s()]+):(\d+):(\d+)\)?$/.exec(line)

    if (!match) continue

    const point = coordinate(match[1], Number(match[2]), Number(match[3]))

    if (point) return point
  }

  return undefined
}

/**
 * Observe top-level errors and provide a callback for a React error boundary.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function observeErrors(emit: (event: typeof Observation.Type) => void, signal: AbortSignal) {
  const seen = new WeakSet<object>()

  function capture(error: unknown, fallback: typeof ErrorType.Type, event?: ErrorEvent) {
    if (signal.aborted) return

    if (typeof error === "object" && error !== null) {
      if (seen.has(error)) return

      seen.add(error)
      queueMicrotask(() => seen.delete(error))
    }

    try {
      const type = error instanceof Error && known(error.name) ? error.name : fallback
      const point = event ? coordinate(event.filename, event.lineno, event.colno) : frame(error)

      emit({ _tag: "error", type, ...point ? { location: point } : {} })
    } catch {
      // An arbitrary rejection may throw when inspected.
      emit({ _tag: "error", type: fallback })
    }
  }

  window.addEventListener("error", (event: Event) => {
    if (event instanceof ErrorEvent) capture(event.error, "Error", event)
    else if (event.target instanceof Element) emit({ _tag: "resource" })
  }, { capture: true, signal })

  window.addEventListener("unhandledrejection", (event) => capture(event.reason, "UnhandledRejection"), { signal })

  return (error: unknown) => capture(error, "RenderError")
}
