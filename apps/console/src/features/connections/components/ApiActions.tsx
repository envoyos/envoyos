/**
 * Choose what apps may ask an imported API to do.
 * @stability unstable
 * @since 0.0.1
 */
import type { Route } from "@envoyos/protocol/OpenApi"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"

import { toolTitle } from "../model/toolOperation.ts"

/**
 * The document's operations as a checklist, with a shortcut for the ones that only read.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApiActions({ routes, selected, change }: {
  routes: ReadonlyArray<Route>
  selected: ReadonlyArray<string>
  change: (selected: ReadonlyArray<string>) => void
}) {
  const reads = routes.filter((route) => route.method === "GET").map((route) => route.id)

  return (
    <fieldset className="grid min-w-0 gap-1.5">
      <legend className="sr-only">What apps can use</legend>
      <div className="flex min-h-7 flex-wrap items-center gap-2">
        <span className="mr-auto">
          What apps can use <span className="text-fg-muted tabular-nums">{selected.length} of {routes.length}</span>
        </span>
        {reads.length > 0 && reads.length < routes.length && (
          <Button size="sm" type="button" variant="ghost" onClick={() => change(reads)}>Only reads</Button>
        )}
        <Button
          size="sm"
          type="button"
          variant="ghost"
          onClick={() => change(selected.length === routes.length ? [] : routes.map((route) => route.id))}
        >
          {selected.length === routes.length ? "None" : "All"}
        </Button>
      </div>
      <div className="grid max-h-60 overflow-y-auto overscroll-contain rounded-lg border border-hairline p-1">
        {routes.map((route) => (
          <label
            key={route.id}
            className="flex min-h-8 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1 hover:bg-hover"
          >
            <Checkbox
              checked={selected.includes(route.id)}
              onCheckedChange={(checked) =>
                change(checked ? [...selected, route.id] : selected.filter((id) => id !== route.id))}
            />
            <span className="min-w-0 flex-1 wrap-anywhere" title={route.description}>
              {toolTitle(route.description)}
            </span>
            {route.method !== "GET" && (
              <span className="text-xs text-fg-muted">{route.method === "DELETE" ? "Deletes" : "Changes"}</span>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
