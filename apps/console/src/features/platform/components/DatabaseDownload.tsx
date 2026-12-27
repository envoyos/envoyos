/**
 * The download of an app's database: prepared on demand, then ready for 15 minutes.
 * @stability unstable
 * @since 0.0.1
 */
import type { Managed } from "@envoyos/protocol/Agent"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { DownloadIcon } from "@envoyos/ui/icons"
import { useRouteContext } from "@tanstack/react-router"

import type { HostRequests } from "../hooks/useHostRequests.ts"

/**
 * One button that prepares the copy and turns into its download link.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DatabaseDownload({ app, name, requests }: {
  app: typeof Managed.Type
  name: string
  requests: HostRequests
}) {
  const { origin } = useRouteContext({ from: "__root__" })
  const { send, disabled, last } = requests
  const { id, slug, revision } = app

  if (app.exportUntil > Date.now()) {
    return (
      <a
        className={buttonVariants({ variant: "secondary" })}
        href={origin + "/system/installations/" + id + "/export"}
        aria-label={"Download the data of " + name}
      >
        <DownloadIcon /> Download
      </a>
    )
  }

  return (
    <Button
      variant="secondary"
      disabled={disabled}
      loading={last?.phase === "running" && last.request.action === "export" && last.request.id === id}
      aria-label={"Prepare a download of the data of " + name}
      onClick={() => send({ action: "export", id, slug, revision })}
    >
      Prepare download
    </Button>
  )
}
