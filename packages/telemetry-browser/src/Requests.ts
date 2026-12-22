/**
 * Time API requests in the page. This module loads with the app, so it only records samples; the telemetry loaded
 * after the app mounts turns them into histograms (`Histogram.ts`). Requests made before telemetry loads still count.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Exit } from "effect"
import { HttpClient } from "effect/http"

/**
 * One finished request. `status` is the response status, or `undefined` when no response arrived.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Sample {
  readonly method: string
  readonly url: string
  readonly status: number | undefined
  readonly milliseconds: number
}

/**
 * Samples waiting for the next telemetry flush. `take` returns and clears them.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Samples {
  readonly push: (sample: Sample) => void
  readonly take: () => Array<Sample>
}

// Samples past this many between two flushes are dropped, so a page whose telemetry never loads stays bounded.
const sampleLimit = 10000

/**
 * Make an empty sample buffer.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const make = (): Samples => {
  const samples: Array<Sample> = []

  return {
    push: (sample) => {
      if (samples.length < sampleLimit) samples.push(sample)
    },
    take: () => samples.splice(0)
  }
}

/**
 * The page's samples. An app's API client records into them and the installed telemetry drains them.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const page: Samples = make()

/**
 * Time every request of `client` into `samples`. An interrupted request is not recorded.
 *
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const observe = (samples: Samples) => (client: HttpClient.HttpClient) =>
  HttpClient.transform(client, (response, request) =>
    Effect.suspend(() => {
      const started = performance.now()

      return response.pipe(Effect.onExit((exit) =>
        Effect.sync(() => {
          if (Exit.hasInterrupts(exit)) return

          samples.push({
            method: request.method,
            url: request.url,
            status: Exit.isSuccess(exit) ? exit.value.status : undefined,
            milliseconds: performance.now() - started
          })
        })
      ))
    }))
