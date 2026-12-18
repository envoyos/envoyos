/**
 * Resource readings from the computer running the native development server.
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect, Metric } from "effect"
import { statfs } from "node:fs/promises"
import { cpus, freemem, totalmem } from "node:os"

import { provider } from "./Provider.ts"

// Docker Desktop exporters see the Linux VM. Sample on the host only for the local dev collector.
/** @internal */
export const developmentHost = Effect.gen(function*() {
  if ((yield* provider) !== "grafana" || !(yield* Config.Boolean("FIXTURES").pipe(Config.withDefault(false)))) {
    return false
  }

  const environment = yield* Config.String("ENVIRONMENT").pipe(Config.withDefault(""))
  const endpoint = yield* Config.String("TELEMETRY_ENDPOINT").pipe(Config.withDefault(""))

  return environment === "development" && /^http:\/\/127\.0\.0\.1:\d+$/.test(endpoint)
})

function cpuTimes() {
  const cores = cpus()
  let total = 0
  let idle = 0

  for (const { times } of cores) {
    total += times.user + times.nice + times.sys + times.idle + times.irq
    idle += times.idle
  }

  return { count: cores.length, total, idle }
}

/** @internal */
export function hostSampler() {
  let previous = cpuTimes()

  return Effect.gen(function*() {
    const current = cpuTimes()
    const elapsed = current.total - previous.total
    const idle = current.idle - previous.idle
    const comparable = current.count === previous.count && elapsed > 0 && idle >= 0 && idle <= elapsed
    previous = current

    // The OTLP encoder omits non-finite values. A missed sample must not repeat an old value.
    yield* Metric.update(Metric.gauge("platform_dev_host_cpu_percent"), comparable ? 100 * (1 - idle / elapsed) : NaN)
    yield* Metric.update(Metric.gauge("platform_dev_host_memory_free_bytes"), freemem())
    yield* Metric.update(Metric.gauge("platform_dev_host_memory_total_bytes"), totalmem())

    const disk = yield* Effect.result(Effect.tryPromise(() => statfs("/")).pipe(Effect.timeout("500 millis")))
    const root = disk._tag === "Success" ? disk.success : undefined

    yield* Metric.update(Metric.gauge("platform_dev_host_root_free_bytes"), root ? root.bavail * root.bsize : NaN)
    yield* Metric.update(Metric.gauge("platform_dev_host_root_size_bytes"), root ? root.blocks * root.bsize : NaN)
  })
}
