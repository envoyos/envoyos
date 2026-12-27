/**
 * The database size of each app. The host reports these separately from the shared PostgreSQL readings.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/ui/table"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { useScreen } from "../../../hooks/useScreen.ts"
import { hostStatusAtom } from "../../platform/atoms/host.ts"

interface AppDatabase {
  readonly id: string
  readonly slug: string
  readonly databaseBytes: number
}

const sample = Array.from({ length: 4 }, (_, index): AppDatabase => ({
  id: "sample-" + index,
  slug: "application",
  databaseBytes: (4 - index) * 4_000_000
}))

function DatabaseTable({ apps }: { apps: ReadonlyArray<AppDatabase> }) {
  const format = useFormat()
  const { href } = useScreen()
  const sorted = [...apps].sort((a, b) => b.databaseBytes - a.databaseBytes)
  const largest = sorted[0]?.databaseBytes ?? 0

  return (
    <Table aria-label="App databases" className="table-fixed">
      <TableHeader>
        <TableRow>
          <TableHead>App</TableHead>
          <TableHead className="hidden w-[45%] @min-lg/table:table-cell">
            <span className="sr-only">Share</span>
          </TableHead>
          <TableHead numeric className="w-28">Size</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sorted.map(({ id, slug, databaseBytes }) => (
          <TableRow key={id} className="relative">
            <TableCell className="truncate font-medium">
              <a className="focus-ring rounded-sm after:absolute after:inset-0" href={href("applications", slug)}>
                <AppLabel app={slug} />
              </a>
            </TableCell>
            <TableCell className="hidden @min-lg/table:table-cell">
              <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-field-2">
                <span
                  className="block h-full rounded-full bg-chart-1"
                  style={{ width: largest ? 100 * databaseBytes / largest + "%" : 0 }}
                />
              </span>
            </TableCell>
            <TableCell numeric>{format.bytes(databaseBytes)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/**
 * The database size of each installed app, largest first. A row opens the app.
 * @internal
 */
export function ApplicationDatabases() {
  const result = useAtomValue(hostStatusAtom)
  const refresh = useAtomRefresh(hostStatusAtom)
  const host = Option.getOrUndefined(AsyncResult.value(result))
  const apps = (host?.managed ?? []).filter((app) => !app.static && app.status !== "removed")

  return (
    <section className="grid min-w-0 gap-2.5">
      <h2 className="px-1 text-[13px] leading-5 font-medium text-ink">Apps</h2>
      {result._tag === "Initial" ?
        (
          <Skeleton loading label="Loading databases">
            <DatabaseTable apps={sample} />
          </Skeleton>
        ) :
        result._tag === "Failure" && !host ?
        (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-panel px-4 py-2.5 text-[13px] text-fg-muted shadow-card"
          >
            Couldn’t load app databases.
            <Button variant="secondary" onClick={refresh}>Try again</Button>
          </div>
        ) :
        apps.length > 0 ?
        <DatabaseTable apps={apps} /> :
        (
          <p role="status" className="rounded-xl bg-panel px-4 py-3 text-[13px] text-fg-muted shadow-card">
            No app has a database yet
          </p>
        )}
    </section>
  )
}
