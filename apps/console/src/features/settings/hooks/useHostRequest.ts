/**
 * One page's requests to the server's host agent, followed from the click to the host's answer.
 * @stability unstable
 * @since 0.0.1
 */
import type { HostStatus, Request } from "@envoyos/protocol/Agent"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useCallback, useEffect, useState } from "react"

import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { applicationsAtom } from "../../platform/atoms/applications.ts"
import { hostStatusAtom, manageHost } from "../../platform/atoms/host.ts"

type Command = typeof Request.Type

interface Sent {
  readonly request: Command
  /** The receipt's ID, once the server has queued the request. */
  readonly id?: string
  readonly error?: string
}

/**
 * The page's last request and what became of it.
 * @internal
 */
export interface HostAnswer {
  readonly request: Command
  readonly phase: "running" | "failed" | "complete"
  readonly message: string
}

/**
 * What `useHostRequest` returns.
 * @internal
 */
export interface HostRequest {
  /** `undefined` before the first report, `null` when the server has no host agent. */
  readonly host: typeof HostStatus.Type | null | undefined
  /** The host can take no request now. */
  readonly disabled: boolean
  readonly answer: HostAnswer | undefined
  readonly send: (request: Command) => void
}

const answerOf = (sent: Sent, host: HostRequest["host"]): HostAnswer => {
  const { request, id, error } = sent
  if (error !== undefined) return { request, phase: "failed", message: error }

  const receipt = host?.history.find((item) => item.id === id)

  return { request, phase: receipt?.phase ?? "running", message: receipt?.message ?? "" }
}

/**
 * Reads the host report, sends requests and follows the last one to its receipt.
 * @internal
 */
export function useHostRequest(): HostRequest {
  const result = useAtomValue(hostStatusAtom)
  const refresh = useAtomRefresh(hostStatusAtom)
  const refreshApplications = useAtomRefresh(applicationsAtom)
  const { submit, pending } = useWrite(manageHost)
  const [sent, setSent] = useState<Sent>()

  const host = Option.getOrUndefined(AsyncResult.value(result))
  const answer = sent && answerOf(sent, host)

  const send = useCallback((request: Command) => {
    setSent({ request })

    void submit(request).then((exit) => {
      setSent(
        exit._tag === "Success"
          ? { request, id: exit.value.id }
          : {
            request,
            error: failureMessage(AsyncResult.fromExit(exit)) ?? "Couldn’t reach the server. Try again."
          }
      )
      refresh()
    })
  }, [submit, refresh])

  // A finished request can change the installed apps, so the list refetches once it settles.
  const settled = sent?.id !== undefined && answer?.phase !== "running" ? sent.id : undefined
  useEffect(() => {
    if (settled !== undefined) refreshApplications()
  }, [settled, refreshApplications])

  return {
    host,
    disabled: !host || result._tag === "Failure" || host.offline || pending || answer?.phase === "running" ||
      host.history[0]?.phase === "running",
    answer,
    send
  }
}
