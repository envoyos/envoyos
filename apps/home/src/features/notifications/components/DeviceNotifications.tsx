/**
 * The "Notifications on this device" settings: turn web push on or off for this browser and send a test alert.
 * @stability unstable
 * @since 0.0.1
 */
import { origins } from "@envoyos/react/Branding"
import { useAtomSet, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Cause, Option, Predicate } from "effect"
import { AsyncResult } from "effect/reactivity"

import { devicePushAtom, disablePushAtom, enablePushAtom, testPushAtom } from "../atoms/push.ts"

const failures: Record<string, string> = {
  PermissionDenied:
    "Notifications are blocked for this site. Allow them in your browser’s site settings, then try again.",
  WorkerUnavailable: "Home couldn’t start its notification worker. Reload the page and try again.",
  SubscriptionFailed: "Your browser’s push service didn’t answer. Try again in a few minutes.",
  Unavailable: "Web push isn’t set up for this workspace yet. Inbox and other channels still work.",
  RateLimited: "This device registered a moment ago. Wait a minute, then try again."
}

function failureOf(result: AsyncResult.AsyncResult<unknown, unknown>) {
  if (result._tag !== "Failure" || result.waiting) return undefined

  const error = Option.getOrUndefined(Cause.findErrorOption(result.cause))
  const reason = Predicate.hasProperty(error, "reason") ? error.reason : undefined
  const tag = Predicate.hasProperty(error, "_tag") ? error._tag : undefined
  const key = typeof reason === "string" && Object.hasOwn(failures, reason) ? reason : tag

  if (key === "FreshSignInRequired") {
    return (
      <>
        Verify it’s you before changing notifications.{" "}
        <a className="underline" href={origins("home").account + "?destination=home"}>Sign in again</a>
      </>
    )
  }

  return typeof key === "string" && Object.hasOwn(failures, key)
    ? failures[key]
    : "Couldn’t change notifications on this device. Check your connection and try again."
}

/**
 * Turn web push on or off for this browser. Turning it on asks the browser for permission, so it must start from a
 * click.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DeviceNotifications() {
  const state = useAtomValue(devicePushAtom)
  const enabled = useAtomValue(enablePushAtom)
  const disabled = useAtomValue(disablePushAtom)
  const tested = useAtomValue(testPushAtom)
  const enable = useAtomSet(enablePushAtom)
  const disable = useAtomSet(disablePushAtom)
  const test = useAtomSet(testPushAtom)

  const current = Option.getOrUndefined(AsyncResult.value(state))
  const on = current?._tag === "On"
  const busy = enabled.waiting || disabled.waiting || state.waiting
  const failure = failureOf(enabled) ?? failureOf(disabled) ?? failureOf(tested) ?? failureOf(state)

  return (
    <section className="grid gap-3" aria-labelledby="device-notifications">
      <div className="grid gap-1">
        <h3 id="device-notifications" className="font-semibold">Notifications on this device</h3>
        <p className="text-xs text-fg-muted" role="status">
          {current?._tag === "Unsupported"
            ? "This browser can’t receive notifications from Home. Your inbox still gets every alert."
            : on
            ? "This device receives alerts your delivery rules send to push, even when Home is closed."
            : "Get alerts on this device, even when Home is closed. Your delivery rules decide which alerts arrive."}
        </p>
      </div>
      {current?._tag !== "Unsupported" && (
        <div className="flex flex-wrap gap-2">
          {on ?
            (
              <>
                <Button
                  variant="secondary"
                  loading={tested.waiting}
                  disabled={busy || tested.waiting}
                  onClick={() => test()}
                >
                  Send test notification
                </Button>
                <Button
                  variant="ghost"
                  loading={disabled.waiting}
                  disabled={busy}
                  onClick={() => disable({ channel: current.channel.id })}
                >
                  Turn off
                </Button>
              </>
            ) :
            (
              <Button
                variant="secondary"
                loading={enabled.waiting}
                disabled={busy || current === undefined}
                onClick={() => enable()}
              >
                Turn on notifications
              </Button>
            )}
        </div>
      )}
      {on && tested._tag === "Success" && !tested.waiting && (
        <p className="text-xs text-fg-muted" role="status">
          Test sent to your inbox. It reaches this device if a delivery rule includes push.
        </p>
      )}
      {failure && <p className="text-xs text-danger-fg" role="alert">{failure}</p>}
    </section>
  )
}
