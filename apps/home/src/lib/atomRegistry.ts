/**
 * Keep launcher queries and pending edits within one verified desktop.
 * @stability unstable
 * @since 0.0.1
 */
import type { SystemBootstrap } from "@envoyos/api/Bootstrap"
import { HomeSummary } from "@envoyos/api/Dashboard"
import { apiConnectionAtom } from "@envoyos/client/Connection"
import { origins } from "@envoyos/react/Branding"
import { createRuntime } from "@envoyos/react/Runtime"
import * as Requests from "@envoyos/telemetry-browser/Requests"
import { Schema } from "effect"
import { AsyncResult } from "effect/reactivity"

import { homeAtom } from "../atoms/home.ts"

/**
 * Bind Home preferences and widget requests to the current browser grant. The desktop's summary starts from the one the
 * bootstrap carries, so the first frame has the owner's apps and icons.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export function homeRuntime(session?: SystemBootstrap) {
  // The entry decodes `desktop` as unknown to keep its schema out of the first download. The server encoded it with the
  // same release's schema, so a mismatch is a defect.
  const summary = session?.desktop === undefined ? undefined : Schema.decodeUnknownSync(HomeSummary)(session.desktop)
  const runtime = createRuntime({
    app: "home",
    principal: session?.actor.id ?? "local",
    grantRevision: session?.revision ?? "local"
  }, summary && [[homeAtom, AsyncResult.success(summary), { skipInitialRun: true }]])
  if (session) {
    runtime.registry.set(apiConnectionAtom, {
      _tag: "Live",
      origin: origins("home").api,
      csrf: session.csrf,
      observe: Requests.observe(Requests.page)
    })
  }
  return runtime
}
