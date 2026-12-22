import { humanize } from "../../../lib/humanize.ts"

/** @internal */
export function triggerName(topic: string, app: string | undefined) {
  return humanize(topic) + " in " + (app ?? "an unavailable app")
}
