/**
 * A first load that failed or is taking too long, each with a retry. Kept apart from the opening frame, which the
 * entry loads before the illustrations. The landing route and `QueryState` both load this module, so the slow-load
 * notice adds no file to the landing.
 * @stability unstable
 * @since 0.0.1
 */
import { Button, buttonVariants } from "@envoyos/ui/button"
import { IllustrationFailed, IllustrationOffline } from "@envoyos/ui/illustrations/lifecycle"
import { type ReactNode, useEffect, useState } from "react"

/**
 * Say what could not load and offer to load it again. `subject` is a noun phrase from the screen, such as
 * "this run" or "runs". On a record page, `back` links to the list the record belongs to.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function LoadFailure({ subject, offline, retry, back }: {
  subject: string
  offline: boolean
  retry: () => void
  back?: { readonly href: string; readonly label: string } | undefined
}) {
  return (
    <div role="alert" className="grid min-h-[50dvh] content-center justify-items-center gap-3 p-6 text-center">
      {offline ? <IllustrationOffline /> : <IllustrationFailed />}
      <h2 className="text-sm font-medium">{offline ? "You’re offline" : "Couldn’t load " + subject}</h2>
      <p className="max-w-xs text-pretty text-[13px] text-fg-muted">
        {offline
          ? "Reconnect to the internet, then try again."
          : "Try again in a moment. If this continues, check your workspace connection."}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="secondary" size="sm" onClick={retry}>Try again</Button>
        {back && <a className={buttonVariants({ variant: "ghost", size: "sm" })} href={back.href}>{back.label}</a>}
      </div>
    </div>
  )
}

/**
 * How long a first load may run before the screen offers to try again.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const slowLoad = 10_000

/**
 * Keep a first load's skeleton in place and add "Still connecting…" with a retry once it has run for `slowLoad`.
 * `QueryState` wraps its `pending` in this; a screen that renders its own skeletons wraps them itself and passes
 * `loading`, so its content stays mounted when the load finishes.
 *
 * ```tsx
 * <StillConnecting loading={result._tag === "Initial"} retry={refresh}>{cards}</StillConnecting>
 * ```
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StillConnecting(
  { children, retry, loading = true }: { children: ReactNode; retry: () => void; loading?: boolean }
) {
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    if (!loading) {
      setSlow(false)
      return
    }
    if (slow) return

    const timer = setTimeout(() => setSlow(true), slowLoad)

    return () => clearTimeout(timer)
  }, [loading, slow])

  return (
    <>
      {loading && slow && (
        <div
          role="status"
          className="mx-3 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline bg-panel px-4 py-2.5 text-fg-muted @min-[720px]:mx-[22px]"
        >
          Still connecting…
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setSlow(false)
              retry()
            }}
          >
            Try again
          </Button>
        </div>
      )}
      {children}
    </>
  )
}
