/**
 * System surface validation lives outside the registry it authorizes.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import { SystemBootstrap } from "@envoyos/api/Bootstrap"
import { origins } from "@envoyos/react/Branding"
import { useNow } from "@envoyos/react/Browser"
import { httpRuntime, launchMark } from "@envoyos/react/Runtime"
import { bootstrap } from "@envoyos/sdk/Bootstrap"
import { Forbidden } from "@envoyos/sdk/Errors"
import { Cause, Clock, Data, Effect, Option, Predicate } from "effect"
import { HttpClient, HttpClientError } from "effect/http"
import { AsyncResult, Atom } from "effect/reactivity"
import { createContext, type ReactNode, use, useEffect, useState } from "react"

import { IdentityMark } from "./IdentityMark.tsx"

type Surface = "home" | "console"

// Keeps the `RateLimited` tag so the screen reads one failure shape, with the retry time made absolute.
class RetryLater extends Data.TaggedError("RateLimited")<{ readonly retryAt: number | undefined }> {}

type Verified = { session: SystemBootstrap; refresh: () => void; refreshing: boolean; offline: boolean }
const context = createContext<Verified | undefined>(undefined)

/** @internal */
export function useLaunch() {
  return use(context)
}

/**
 * Retain reads only across transport outages. A policy or session failure breaks the
 * chain, even if the next attempt also fails before reaching the server. A registry's initial value for the result seeds
 * `source`.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function retainOnOutage<A, E>(source: Atom.Atom<AsyncResult.AsyncResult<A, E>>) {
  return Atom.transform(source, (get, atom) => {
    const result = get(atom)
    if (result._tag !== "Failure") return result
    // AtomHttpApi queries die with client errors, so a lost connection may arrive as a defect instead of a failure.
    const error =
      result.cause.reasons.flatMap((reason) =>
        Cause.isFailReason(reason) ? [reason.error] : Cause.isDieReason(reason) ? [reason.defect] : []
      )[0]
    // HttpApiClient reports undeclared gateway statuses as response decoding failures.
    const transient = HttpClient.isTransientError(error) ||
      (HttpClientError.isHttpClientError(error) && error.response && HttpClient.isTransientResponse(error.response)) ||
      Predicate.isTagged(error, "Unavailable") ||
      Predicate.isTagged(error, "RateLimited")
    return AsyncResult.failureWithPrevious(result.cause, {
      previous: transient ? get.self<AsyncResult.AsyncResult<A, E>>() : Option.none(),
      waiting: result.waiting
    })
  }, { initialValueTarget: source })
}

function launch(surface: Surface) {
  const origin = origins(surface === "home" ? "home" : "app").api
  const page: Window & { envoyosLaunch?: Promise<Response | null> } = window
  let lastProof: string | undefined
  let generation = 0
  const read = Effect.gen(function*() {
    const pending = page.envoyosLaunch
    delete page.envoyosLaunch

    const session = yield* bootstrap(
      SystemBootstrap,
      origin + "/system/bootstrap/" + surface,
      pending && Effect.promise(() => pending)
    ).pipe(
      // The retry button counts down to an absolute time, so it survives a re-render.
      Effect.catchTag("RateLimited", ({ retryAfter }) =>
        Effect.gen(function*() {
          const now = yield* Clock.currentTimeMillis

          return yield* new RetryLater({ retryAt: retryAfter === undefined ? undefined : now + retryAfter * 1000 })
        }))
    )
    if (
      session.origin !== origin || (surface === "console" && session.actor.kind !== "owner") ||
      !session.grants.includes(surface)
    ) {
      return yield* new Forbidden()
    }
    if (session.csrf !== lastProof) {
      generation++
      lastProof = session.csrf
    }
    return { session, generation }
  })

  return httpRuntime.atom(read).pipe(Atom.refreshOnWindowFocus, retainOnOutage, Atom.setIdleTTL(0))
}

// The kit's secondary pill button, drawn without the kit component: these screens render from the entry chunk, and the
// button primitive and class merging would add about 20 KB compressed to the Console entry. Keep it at the kit's md
// size: `--control-md`, and the touch height on coarse pointers.
const buttonClass =
  "inline-flex h-(--control-md) pointer-coarse:h-(--control-touch) shrink-0 items-center justify-center gap-1.5 " +
  "whitespace-nowrap rounded-full px-2.5 text-xs font-medium select-none outline-none focus-ring press " +
  "surface-control text-fg disabled:opacity-45"

function RetryAfter({ until, retry }: { until: number; retry: () => void }) {
  const seconds = Math.ceil((until - useNow(1000).getTime()) / 1000)

  return (
    <button type="button" disabled={seconds > 0} onClick={retry} className={buttonClass + " min-w-28 tabular-nums"}>
      {seconds > 0 ? "Retry in " + seconds + "s" : "Retry"}
    </button>
  )
}

/** @internal */
export function Launch({ surface, opening, signedOut, unavailable, children }: {
  surface: Surface
  opening?: ReactNode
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
    if (document.querySelector("[data-launch], [data-home-opening]")) return null
    return opening ?? (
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
    const limited = Predicate.isTagged(error, "RateLimited")
    const retryAt = limited ? error.retryAt : undefined

    const fallback = (
      <main className="grid min-h-dvh content-center justify-items-center gap-4 p-6 text-center">
        <IdentityMark app={surface} size={48} />
        <h1 role="alert" className="text-lg font-semibold tracking-tight">
          {denied
            ? "Owner access required"
            : stale
            ? "This app needs to reload."
            : limited
            ? "Too many requests"
            : "Couldn’t reach the workspace."}
        </h1>
        <p className="max-w-xs text-pretty text-[13px] text-fg-muted">
          {denied ?
            "Sign in with the workspace owner’s account to continue."
            : stale ?
            "Reload to get the latest version."
            : limited ?
            "Wait a moment before trying again."
            : "Check your connection and try again."}
        </p>
        {retryAt !== undefined ?
          <RetryAfter until={retryAt} retry={refresh} /> :
          !denied && (
            <button type="button" className={buttonClass} onClick={stale ? () => location.reload() : refresh}>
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
      key={JSON.stringify([session.origin, session.actor.id, session.revision, generation])}
      value={{ session, refresh, refreshing: result.waiting, offline: result._tag === "Failure" }}
    >
      {children(session)}
    </context.Provider>
  )
}
