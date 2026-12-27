/**
 * What the owner must know about the application host before anything else on the page. A healthy host shows nothing.
 * @stability unstable
 * @since 0.0.1
 */
import { Alert } from "@envoyos/ui/alert"
import { Button, buttonVariants } from "@envoyos/ui/button"

import { useScreen } from "../../../hooks/useScreen.ts"
import type { HostRequests } from "../hooks/useHostRequests.ts"

/**
 * The host's problems and the request that failed last. `quiet` leaves that failure to an open dialog that shows it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function HostNotices({ requests, quiet = false }: { requests: HostRequests; quiet?: boolean }) {
  const { href } = useScreen()
  const { host, failed, stale, last, forget, refresh } = requests
  const refused = !quiet && last?.phase === "failed" ? last : undefined
  const stopped = host?.offline
  // The row takes no space on a page whose host is healthy.
  if (!failed && !stopped && !stale && !host?.inspectionErrors?.length && !host?.kit?.required && !refused) return null

  const retry = <Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>

  return (
    <div className="grid gap-2">
      {failed && (
        <Alert announce tone="danger" title="Couldn’t load the app host" action={retry}>
          You can open your apps. Installing and changing them needs the host.
        </Alert>
      )}
      {stopped && (
        <Alert announce tone="danger" title="The app host stopped responding">
          Check that EnvoyOS is running on your server. Apps change again when it answers.
        </Alert>
      )}
      {host && !stopped && stale && (
        <Alert announce tone="warning" title="Couldn’t refresh the app host" action={retry}>
          This page shows its last report.
        </Alert>
      )}
      {host?.inspectionErrors?.map((message) => <Alert key={message} announce tone="warning">{message}</Alert>)}
      {host?.kit?.required && (
        <Alert
          announce
          tone="warning"
          title="Save a new recovery kit"
          action={
            <a className={buttonVariants({ size: "sm", variant: "secondary" })} href={href("backups")}>Open backups</a>
          }
        >
          Your server changed since you saved the last one.
        </Alert>
      )}
      {refused && (
        <Alert
          announce
          tone="danger"
          title="That didn’t work"
          action={<Button size="sm" variant="secondary" onClick={forget}>Dismiss</Button>}
        >
          {refused.message}
        </Alert>
      )}
    </div>
  )
}
