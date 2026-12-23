/**
 * Pending, failure and refresh states for one route-owned query.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { useLocation } from "@tanstack/react-router"
import { Cause, Option } from "effect"
import { HttpClientError } from "effect/http"
import { AsyncResult, type Atom } from "effect/reactivity"
import { createContext, type ReactNode, use } from "react"

import { useScreen } from "../hooks/useScreen.ts"
import { failureTag } from "../lib/failureMessage.ts"
import { LoadFailure, StillConnecting } from "./LoadFailure.tsx"
import { NotFound } from "./NotFound.tsx"
import { RefreshFailed } from "./RefreshFailed.tsx"

// A request that never reached the server fails with a transport error, as a dropped connection does.
const unreachable = (cause: Cause.Cause<unknown>) =>
  cause.reasons.some((reason) => {
    const error = Cause.isFailReason(reason) ? reason.error : Cause.isDieReason(reason) ? reason.defect : undefined
    return HttpClientError.isHttpClientError(error) && error.reason._tag === "TransportError"
  })

// Set below the outermost query, so only the query that reads a record page's record speaks for the record.
const Nested = createContext(false)

/**
 * Render `children` from the last success. Only a first-load failure replaces the content. A failed refresh keeps
 * the last results and shows a notice whose Retry refreshes this atom alone. A first load that runs past `slowLoad`
 * adds "Still connecting…" with a retry above `pending`. On a record page the outermost query reads the record:
 * `Missing` shows `NotFound`, and a failure links back to the list. A list page whose `before` cursor the server no
 * longer knows fails `Invalid` and links to the first page.
 *
 * ```tsx
 * export function RunsScreen() {
 *   return (
 *     <QueryState atom={runsAtom(undefined)} name="runs" pending={<RunsSkeleton />}>
 *       {(page) => <RunList runs={page.items} />}
 *     </QueryState>
 *   )
 * }
 * ```
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function QueryState<A, E>({ atom, name, pending, children }: {
  atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  name: string
  pending: ReactNode
  children: (value: A) => ReactNode
}) {
  const result = useAtomValue(atom)
  const refresh = useAtomRefresh(atom)
  const value = AsyncResult.value(result)
  const nested = use(Nested)
  const { href, view, name: list } = useScreen()
  // A record page's path names the record, as in `/runs/<id>`. Its outermost query reads that record.
  const recordPage = useLocation({ select: (location) => !!location.pathname.split("/")[2] })
  const record = recordPage && !nested
  const back = record ? { href: href(view.page), label: "Back to " + list.toLowerCase() } : undefined

  if (Option.isNone(value)) {
    if (!AsyncResult.isFailure(result)) {
      return (
        <StillConnecting retry={refresh}>
          {pending}
        </StillConnecting>
      )
    }
    // The server refuses a cursor it does not know, such as one from before a restart or from another list.
    if (view.before && failureTag(result) === "Invalid") {
      return (
        <NotFound
          title="This page is no longer available"
          description={"The list of " + name + " changed since this link was made."}
          back={{ href: href(view.page, "", ""), label: "Go to the latest " + name }}
        />
      )
    }
    if (back && failureTag(result) === "Missing") {
      return (
        <NotFound
          title={"We couldn’t find this " + name}
          description="It may have been deleted."
          back={back}
        />
      )
    }

    return (
      <LoadFailure
        subject={record ? "this " + name : name}
        offline={!navigator.onLine || unreachable(result.cause)}
        retry={refresh}
        back={back}
      />
    )
  }

  return (
    <Nested value>
      {AsyncResult.isFailure(result) && <RefreshFailed retry={refresh} />}
      {children(value.value)}
    </Nested>
  )
}
