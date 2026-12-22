/**
 * The readable name of an automation trigger.
 * @stability unstable
 * @since 0.0.1
 */
import { humanize } from "../../../lib/humanize.ts"

/**
 * An event topic in readable words and the app that sends it, or a note that the app is gone.
 * @internal
 */
export function triggerName(topic: string, app: string | undefined) {
  return humanize(topic) + " in " + (app ?? "an unavailable app")
}
