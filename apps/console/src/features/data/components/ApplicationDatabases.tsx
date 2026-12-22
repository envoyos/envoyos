/**
 * The database size of each app. The host reports these separately from the shared PostgreSQL readings.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { Skeleton } from "@envoyos/ui/skeleton"
import { useRouterState } from "@tanstack/react-router"

import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/humanize.ts"
import { hostStatusAtom } from "../../platform/atoms/host.ts"

/**
 * The database size of each installed app, or of the app the URL selects.
 * @internal
 */
export function ApplicationDatabases() {
  const format = useFormat()
  const { href } = useScreen()
  const selected = useRouterState({ select: (state) => new URLSearchParams(state.location.searchStr).get("database") })
  const result = useAtomValue(hostStatusAtom)
  const refresh = useAtomRefresh(hostStatusAtom)
  const apps = result._tag === "Success"
    ? (result.value?.managed ?? []).filter((app) => !app.static && app.status !== "removed")
    : []
  const matches = apps.filter((app) => !selected || app.slug === selected)

  return (
    <section className="mx-3 my-4 grid gap-3 @min-[720px]:mx-[22px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium">{selected ? "Application database" : "Application databases"}</h2>
        {selected && <a className="text-fg-muted hover:underline" href={href("database")}>Show all</a>}
      </div>
      <div className="divide-y divide-hairline rounded-lg border border-hairline">
        {matches.map(({ id, slug, databaseBytes }) => (
          <a
            key={id}
            href={selected ? href("applications", slug) : href("database") + "&database=" + encodeURIComponent(slug)}
            className="flex items-center gap-3 px-4 py-3 hover:bg-hover"
          >
            <span className="min-w-0 flex-1 truncate" title={slug}>{humanize(slug)}</span>
            <span className="text-fg-muted tabular-nums">{format.bytes(databaseBytes)}</span>
            {selected && <span>Open app</span>}
          </a>
        ))}
        {result._tag === "Failure" && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-3">
            Couldn’t load app databases.
            <Button variant="secondary" size="sm" onClick={refresh}>Retry</Button>
          </div>
        )}
        {result._tag === "Initial" && (
          <Skeleton loading label="Loading databases">
            <div className="flex items-center gap-3 px-4 py-3">
              <span className="flex-1">Application name</span>
              <span>125 MB</span>
              {selected && <span>Open app</span>}
            </div>
          </Skeleton>
        )}
        {result._tag === "Success" && !matches.length && (
          <p role="status" className="px-4 py-3 text-fg-muted">
            {selected ? "Database details unavailable." : "No managed app databases."}
          </p>
        )}
      </div>
      <h2 className="mt-2 font-medium">Shared PostgreSQL</h2>
    </section>
  )
}
