/**
 * Hold the render errors React error boundaries catch until browser telemetry loads. React hands a caught error only
 * to the root's `onCaughtError`, never to a window `error` event. This module loads with the app, so errors caught
 * before telemetry loads still count.
 *
 * @stability unstable
 * @since 0.0.1
 */

/**
 * A queue of caught render errors. `report` queues an error, or hands it straight to the forwarded callback once one
 * is set. `forward` drains the queue into `capture`, keeps sending new errors there, and returns a function that stops.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface CaughtErrors {
  readonly report: (error: unknown) => void
  readonly forward: (capture: (error: unknown) => void) => () => void
}

// Errors past this many before telemetry loads are dropped, so a page whose telemetry never loads stays bounded.
const queueLimit = 32

/**
 * Make an empty queue.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const make = (): CaughtErrors => {
  const queued: Array<unknown> = []
  let target: ((error: unknown) => void) | undefined

  return {
    report: (error) => {
      if (target) target(error)
      else if (queued.length < queueLimit) queued.push(error)
    },
    forward: (capture) => {
      target = capture

      for (const error of queued.splice(0)) capture(error)

      return () => {
        if (target === capture) target = undefined
      }
    }
  }
}

/**
 * The page's queue. The app's root reports into it through {@link onCaughtError}, and the installed telemetry
 * forwards it.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const page: CaughtErrors = make()

/**
 * Pass as React's `createRoot` option `onCaughtError`. React hands errors an error boundary caught, such as a route's
 * error page, only to this callback, so without it they never reach telemetry. It still logs them, as React's
 * default does.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const onCaughtError = (error: unknown, info: { readonly componentStack?: string | undefined }) => {
  page.report(error)
  // oxlint-disable-next-line eslint/no-console -- React's default logs caught errors, and replacing it keeps the log.
  console.error(error, info.componentStack)
}
