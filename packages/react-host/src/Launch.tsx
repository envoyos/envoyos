/**
 * System surface validation lives outside the registry it authorizes.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import { SystemBootstrap } from "@envoyos/client/Client"
import { origins } from "@envoyos/react/Branding"
import { bootstrap, launchMark } from "@envoyos/react/Runtime"
import { Cause, Effect, Option, Predicate } from "effect"
import { HttpClient, HttpClientError } from "effect/http"
import { AsyncResult, Atom } from "effect/reactivity"
import { createContext, type ReactNode, use, useEffect, useState } from "react"

type Surface = "home" | "console"
type Verified = { session: SystemBootstrap; refresh: () => void; refreshing: boolean; offline: boolean }
const context = createContext<Verified | undefined>(undefined)

/** @internal */
export function useLaunch() {
  return use(context)
}

/**
 * Retain reads only across transport outages. A policy or session failure breaks the
 * chain, even if the next attempt also fails before reaching the server.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function retainOnOutage<A, E>(source: Atom.Atom<AsyncResult.AsyncResult<A, E>>) {
  return Atom.transform(source, (get, atom) => {
    const result = get(atom)
    if (result._tag !== "Failure") return result
    const error = Option.getOrUndefined(Cause.findErrorOption(result.cause))
    // HttpApiClient reports undeclared gateway statuses as response decoding failures.
    const transient = HttpClient.isTransientError(error) ||
      (HttpClientError.isHttpClientError(error) && error.response && HttpClient.isTransientResponse(error.response)) ||
      Predicate.isTagged(error, "Unavailable") ||
      Predicate.isTagged(error, "RateLimited")
    return AsyncResult.failureWithPrevious(result.cause, {
      previous: transient ? get.self<AsyncResult.AsyncResult<A, E>>() : Option.none(),
      waiting: result.waiting
    })
  })
}

function launch(surface: Surface) {
  const origin = origins(surface === "home" ? "home" : "app").api
  const page: Window & { envoyosLaunch?: Promise<Response | null> } = window
  let lastProof: string | undefined
  let generation = 0
  const read = Effect.gen(function*() {
    const pending = page.envoyosLaunch
    delete page.envoyosLaunch

    const session = yield* bootstrap(SystemBootstrap, origin + "/system/bootstrap/" + surface, pending)
    if (
      session.installation !== origin || (surface === "console" && session.actor.kind !== "owner") ||
      !session.grants.includes(surface)
    ) {
      return yield* Effect.fail({ _tag: "Forbidden" } as const)
    }
    if (session.csrf !== lastProof) {
      generation++
      lastProof = session.csrf
    }
    return { session, generation }
  })

  return Atom.make(read).pipe(Atom.refreshOnWindowFocus, retainOnOutage, Atom.setIdleTTL(0))
}

/** @internal */
export function Launch({ surface, signedOut, unavailable, children }: {
  surface: Surface
  signedOut: ReactNode
  unavailable?: (fallback: ReactNode) => ReactNode
  children: (session: SystemBootstrap) => ReactNode
}) {
  const [atom] = useState(() => launch(surface))
  const result = useAtomValue(atom)
  const refresh = useAtomRefresh(atom)

  useEffect(() => {
    launchMark("frame")
    const hide = () => {
      document.documentElement.style.visibility = "hidden"
    }
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload()
    }
    // An account switch replaces the session family. Do not retain the old desktop on a network error.
    const identity = surface === "home" && "BroadcastChannel" in window
      ? new BroadcastChannel("envoyos.identity")
      : null
    if (identity) identity.onmessage = () => location.reload()
    window.addEventListener("online", refresh)
    window.addEventListener("pagehide", hide)
    window.addEventListener("pageshow", restore)
    return () => {
      identity?.close()
      window.removeEventListener("online", refresh)
      window.removeEventListener("pagehide", hide)
      window.removeEventListener("pageshow", restore)
    }
  }, [refresh, surface])

  if (result._tag === "Initial") {
    return document.querySelector("[data-launch], [data-home-opening]") ?
      null :
      (
        <main role="status" className="grid min-h-dvh place-items-center">
          Opening {surface === "home" ? "Home" : "Console"}…
        </main>
      )
  }

  const error = result._tag === "Failure" ? Option.getOrUndefined(Cause.findErrorOption(result.cause)) : undefined
  if (Predicate.isTagged(error, "Unauthorized")) return signedOut

  const denied = Predicate.isTagged(error, "Forbidden")
  const stale = Predicate.isTagged(error, "StaleRelease")
  const verified = Option.getOrUndefined(AsyncResult.value(result))
  if (!verified || denied || stale) {
    const fallback = (
      <main className="grid min-h-dvh place-content-center gap-3 text-center">
        <p role="alert">
          {denied ? "Owner access required" : stale ? "This app needs to reload." : "Couldn’t reach the workspace."}
        </p>
        {!denied && (
          <button className="underline" onClick={stale ? () => location.reload() : refresh}>
            {stale ? "Reload" : "Retry"}
          </button>
        )}
      </main>
    )
    return unavailable && Predicate.isTagged(error, "Unavailable") ? unavailable(fallback) : fallback
  }

  const { session, generation } = verified

  return (
    <context.Provider
      key={JSON.stringify([session.installation, session.actor.id, session.revision, generation])}
      value={{ session, refresh, refreshing: result.waiting, offline: result._tag === "Failure" }}
    >
      {children(session)}
    </context.Provider>
  )
}
