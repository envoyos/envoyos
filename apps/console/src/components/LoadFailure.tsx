/**
 * A page that could not load, with a retry. Kept apart from the opening frame, which the entry loads before the
 * illustrations.
 * @stability unstable
 * @since 0.0.1
 */
import { Button, buttonVariants } from "@envoyos/ui/button"
import { IllustrationFailed, IllustrationOffline } from "@envoyos/ui/illustrations/lifecycle"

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
