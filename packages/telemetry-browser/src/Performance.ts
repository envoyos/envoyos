/**
 * Collect final web vitals and navigation durations without retaining entries or page content.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Observation } from "@envoyos/protocol/BrowserTelemetry"
import { type Metric, onCLS, onFCP, onINP, onLCP, onTTFB } from "web-vitals"

type Emit = (event: typeof Observation.Type) => void

// Web Vitals installs page-lifetime observers. Subscribe once across remounts.
let observing = false

const subscribers = new Set<Emit>()

function measure({ name, value }: Metric) {
  if (!Number.isFinite(value) || value < 0) return

  for (const emit of subscribers) {
    if (name === "CLS") emit({ _tag: "shift", value })
    else emit({ _tag: "duration", operation: name, value })
  }
}

/**
 * Release application callbacks when the browser scope ends.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function observePerformance(emit: Emit, signal: AbortSignal) {
  subscribers.add(emit)
  signal.addEventListener("abort", () => subscribers.delete(emit), { once: true })

  if (!observing) {
    observing = true

    onCLS(measure)
    onTTFB(measure)
    onLCP(measure)
    onINP(measure)
    onFCP(measure)
  }

  function load() {
    const entry = performance.getEntriesByType("navigation")[0]

    if (entry?.duration) emit({ _tag: "duration", operation: "load", value: entry.duration })
  }

  if (document.readyState === "complete") load()
  else {
    window.addEventListener("load", () =>
      window.setTimeout(() => {
        if (!signal.aborted) load()
      }, 0), { signal, once: true })
  }
}
