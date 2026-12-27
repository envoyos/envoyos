/**
 * The one ceremony an account screen runs at a time, and the status line that reports it.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { type Cause, Exit } from "effect"
import { createContext, use, useCallback, useRef, useState } from "react"

import { failureCopy } from "../model/failureCopy.ts"

/**
 * The status line under the account panel. `error` marks a failure.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Status {
  readonly text: string
  readonly error?: boolean | undefined
}

/**
 * Where the account flow sends the browser once a ceremony finishes. Live, `leave` replaces the page and `renew`
 * asks Home to exchange the new cookie for its API grant. A preview stays on its page. `openSetup` goes on to the rest
 * of the setup in the same window.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AccountHost {
  readonly leave: (url: string) => void
  readonly renew: (required: boolean) => void
  readonly openSetup: () => Promise<void>
}

/**
 * Run one write and report it. While it runs, `busy` is true, the status reads "Verifying…" and another `run` is
 * ignored. A failure shows its tag's copy or `fallback`, then calls `onFailure` with its cause. `start` calls a write
 * atom in `promiseExit` mode. `initial` is the status before any ceremony runs.
 *
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useCeremony(initial: Status = { text: "" }) {
  const [status, setStatus] = useState<Status>(initial)
  const [busy, setBusy] = useState(false)
  const running = useRef(false)

  const run = useCallback(
    <A, E>(
      start: () => Promise<Exit.Exit<A, E>>,
      fallback: string,
      onSuccess: (value: A) => void,
      onFailure?: (cause: Cause.Cause<E>) => void
    ) => {
      if (running.current) return

      running.current = true
      setBusy(true)
      setStatus({ text: "Verifying…" })

      void start().then((exit) => {
        running.current = false
        setBusy(false)

        if (Exit.isSuccess(exit)) return onSuccess(exit.value)

        setStatus({ text: failureCopy(exit.cause, fallback), error: true })
        onFailure?.(exit.cause)
      })
    },
    []
  )

  return { status, setStatus, busy, run }
}

/**
 * What a screen shares with its panels: the running ceremony, the host and whether passkeys work here.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Ceremony = ReturnType<typeof useCeremony> & { readonly host: AccountHost; readonly passkeys: boolean }

/**
 * Provides the screen's ceremony to its panels.
 *
 * @stability unstable
 * @category context
 * @since 0.0.1
 */
export const CeremonyContext = createContext<Ceremony | null>(null)

/**
 * The enclosing screen's ceremony. Throws outside a screen.
 *
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useCeremonyContext() {
  const ceremony = use(CeremonyContext)
  if (!ceremony) throw new Error("An account panel must render inside an account screen")

  return ceremony
}
