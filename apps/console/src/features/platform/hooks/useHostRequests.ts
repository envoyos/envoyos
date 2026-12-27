/**
 * One screen's requests to the application host: what it sent, how far the host got and what comes next.
 * @stability unstable
 * @since 0.0.1
 */
import type { HostReceipt, HostStatus, Request } from "@envoyos/protocol/Agent"
import { useAtomMount, useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { createContext, use, useCallback, useEffect, useState } from "react"

import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { applicationsAtom } from "../atoms/applications.ts"
import { hostRequestAtom, hostStatusAtom, manageHost } from "../atoms/host.ts"
import type { NextRequest } from "../model/hostActions.ts"

type Host = typeof HostStatus.Type
type Command = typeof Request.Type
type Receipt = typeof HostReceipt.Type

interface Sent {
  readonly request: Command
  /** The receipt's id, once the server has queued the request. */
  readonly id?: string
  readonly next?: NextRequest | undefined
  readonly error?: string
}

/**
 * The request a screen sent last, and what became of it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface HostRequestState {
  readonly request: Command
  readonly phase: "running" | "failed" | "complete"
  readonly message: string
}

/**
 * What `useHostRequests` returns.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface HostRequests {
  /** `undefined` before the first report, `null` when the server has no host agent. */
  readonly host: Host | null | undefined
  readonly failed: boolean
  /** The last read failed, so the report on screen may be old. */
  readonly stale: boolean
  /** The host cannot take a request now. */
  readonly disabled: boolean
  readonly last: HostRequestState | undefined
  readonly send: (request: Command, next?: NextRequest) => void
  readonly forget: () => void
  readonly refresh: () => void
}

const stateOf = (sent: Sent, receipt: Receipt | undefined): HostRequestState => {
  const { request, error, next } = sent
  if (error !== undefined) return { request, phase: "failed", message: error }
  // A finished step with another behind it is still the same action to the owner.
  if (receipt && receipt.phase !== "running" && !(receipt.phase === "complete" && next)) {
    return { request, phase: receipt.phase, message: receipt.message }
  }

  return { request, phase: "running", message: receipt?.phase === "running" ? receipt.message : "" }
}

/**
 * Reads the host report and sends requests to it. While a request runs, the report refreshes every two seconds. `send`
 * takes the request to follow up with, so uninstalling a running app is one action for the owner.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useHostRequests(): HostRequests {
  const result = useAtomValue(hostStatusAtom)
  const refresh = useAtomRefresh(hostStatusAtom)
  const refreshApplications = useAtomRefresh(applicationsAtom)
  const { submit, pending } = useWrite(manageHost)
  const [sent, setSent] = useState<Sent>()

  const host = Option.getOrUndefined(AsyncResult.value(result))
  const receipt = sent?.id === undefined ? undefined : host?.history.find((item) => item.id === sent.id)
  const last = sent && stateOf(sent, receipt)
  useAtomMount(last?.phase === "running" ? hostRequestAtom : hostStatusAtom)

  const send = useCallback((request: Command, next?: NextRequest) => {
    setSent({ request, next })

    void submit(request).then((exit) => {
      setSent(
        exit._tag === "Success"
          ? { request, next, id: exit.value.id }
          : {
            request,
            error: failureMessage(AsyncResult.fromExit(exit)) ??
              "Couldn’t reach the host. Refresh, then try again."
          }
      )
      refresh()
    })
  }, [submit, refresh])

  // A finished request can change the installed apps, so the list refetches once it settles.
  const settled = receipt && receipt.phase !== "running" ? receipt.id : undefined
  useEffect(() => {
    if (settled) refreshApplications()
  }, [settled, refreshApplications])

  useEffect(() => {
    const following = receipt?.phase === "complete" && host ? sent?.next?.(host) : undefined
    if (following) send(following)
  }, [receipt, host, sent, send])

  const stale = AsyncResult.isFailure(result)

  return {
    host,
    failed: stale && host === undefined,
    stale,
    disabled: !host || stale || host.offline || pending || last?.phase === "running" ||
      host.history[0]?.phase === "running",
    last,
    send,
    forget: useCallback(() => setSent(undefined), []),
    refresh
  }
}

const HostRequestsContext = createContext<HostRequests | undefined>(undefined)

/**
 * Shares one app page's host requests between its header and its tabs, so a restart from Settings shows in the header.
 * @stability unstable
 * @category context
 * @since 0.0.1
 */
export const HostRequestsProvider = HostRequestsContext.Provider

/**
 * The host requests of the app page around this component.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function usePageHostRequests() {
  const requests = use(HostRequestsContext)
  if (!requests) throw new Error("An app tab rendered outside its page")

  return requests
}
