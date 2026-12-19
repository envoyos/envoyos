/**
 * App releases are installed independently of the host.
 * @stability unstable
 * @since 0.0.1
 */
import { Installed } from "@envoyos/api/Installations"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { ArrowRightIcon } from "@envoyos/ui/icons"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Schema } from "effect"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/** @internal */
export function InstalledReleases() {
  const { operator, view, href } = useScreen()
  const { result, refresh } = useQuery(operator.list({ ...view, page: "applications", id: "", before: "" }))

  if (result._tag === "Failure") {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 py-3 text-sm">
        Couldn’t load installed apps.
        <Button variant="secondary" size="sm" onClick={refresh}>Retry</Button>
      </div>
    )
  }

  const apps = result._tag === "Initial"
    ? [{
      id: "app",
      slug: "Application",
      name: "Application name",
      publisher: "Publisher",
      version: "1.0.0",
      status: "active",
      healthy: true
    }]
    : result.value.map((row) => row.installation).filter(Schema.is(Installed))

  if (!apps.length) return null

  return (
    <Skeleton loading={result._tag === "Initial"} label="Loading installed apps" className="w-full">
      <section className="grid w-full gap-3 text-left">
        <h2 className="text-sm font-medium text-ink">Installed apps</h2>
        <ul className="grid gap-3 @min-[680px]:grid-cols-2">
          {apps.map((app) => (
            <li key={app.id} className="min-w-0">
              <a
                className="focus-ring flex items-center gap-3 rounded-xl border border-hairline p-4 transition-colors duration-150 hover:bg-hover"
                href={href("applications", app.slug)}
              >
                <AppMark app={app.slug} large />
                <div className="mr-auto min-w-0">
                  <h3 className="truncate font-medium text-ink">{app.name}</h3>
                  <p className="mt-1 truncate text-xs text-fg-muted" title={app.publisher}>{app.publisher}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1 text-xs">
                  <StatusValue name={app.status === "active" && !app.healthy ? "unhealthy" : app.status} />
                  <span className="font-mono text-fg-muted">{app.version}</span>
                </div>
                <ArrowRightIcon size={14} />
              </a>
            </li>
          ))}
        </ul>
      </section>
    </Skeleton>
  )
}
