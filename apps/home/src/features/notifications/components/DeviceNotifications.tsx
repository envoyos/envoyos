/**
 * The "Notifications on this device" settings: turn web push on or off for this browser and send a test alert.
 * @stability unstable
 * @since 0.0.1
 */
import { origins } from "@envoyos/react/Branding"
import { useAtomSet, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Switch } from "@envoyos/ui/switch"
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
    <div className="grid gap-3">
      <SettingsList>
        <SettingsRow
          title="Notifications on this device"
          hint={current?._tag === "Unsupported"
            ? "This browser can’t receive them. Your inbox still gets every alert."
            : "Alerts arrive here even when Home is closed."}
        >
          {current?._tag !== "Unsupported" && (
            <Switch
              aria-label="Notifications on this device"
              checked={on}
              disabled={busy || current === undefined}
              onCheckedChange={(checked) => {
                if (checked) enable()
                else if (on) disable({ channel: current.channel.id })
              }}
            />
          )}
        </SettingsRow>
        {on && (
          <SettingsRow
            title="Test notification"
            hint={tested._tag === "Success" && !tested.waiting
              ? <span role="status">Sent. It arrives here if your delivery rules include push.</span>
              : undefined}
          >
            <Button
              variant="secondary"
              loading={tested.waiting}
              disabled={busy || tested.waiting}
              onClick={() => test()}
            >
              Send
            </Button>
          </SettingsRow>
        )}
      </SettingsList>
      {failure && <p className="px-1 text-xs text-danger-fg" role="alert">{failure}</p>}
      <a
        className="focus-ring justify-self-start rounded px-1 text-xs text-fg-muted underline-offset-2 hover:text-fg hover:underline"
        href={origins("home").console + "/notifications"}
      >
        Choose which alerts you get in Console
      </a>
    </div>
  )
}
