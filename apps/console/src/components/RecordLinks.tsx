import { AppLabel } from "@envoyos/react-host/AppLabel"
import { IconButton } from "@envoyos/ui/icon-button"
import { InfoIcon } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"
import { Predicate } from "effect"
import { useScreen } from "../hooks/useScreen.ts"
import { display, type Entry, keyOf } from "../lib/records.ts"
import { collectionOnly } from "../lib/view.ts"
import { destinations } from "./RecordProperties.tsx"
import { Status } from "./Status.tsx"

/** @stability unstable */
export function AppLink({ app }: { app: string }) {
  const { href } = useScreen()
  if (app === "system") return <AppLabel app={app} />
  return (
    <a
      className="relative z-10 inline-flex min-w-0 max-w-full align-middle hover:text-fg hover:underline underline-offset-2"
      href={href("applications", app)}
    >
      <AppLabel app={app} />
    </a>
  )
}

/** @stability unstable */
export function RecordId({ row }: { row: Entry }) {
  const { view, href } = useScreen()
  const resource = row.resource
  const target = Predicate.isObject(resource) && typeof resource.type === "string" && typeof resource.id === "string"
    ? destinations.get(resource.type)
    : undefined
  const id = keyOf(row)
  const link = view.page === "inbox" ?
    target && Predicate.isObject(resource) ? href(target, String(resource.id)) : undefined :
    view.page === "activity" ?
    href("events", id, view.before) :
    collectionOnly.has(view.page) ?
    undefined :
    view.page === "traces" ?
    typeof row.trace === "string" ? href("traces", row.trace) : undefined :
    href(view.page === "overview" || view.page === "queues" ? "runs" : view.page, id)
  return <Identifier value={id} href={link} />
}

/** @stability unstable */
export function SampleStatus({ row }: { row: Entry }) {
  const label = typeof row.collectedAt === "number"
    ? "Last updated " + display("at", row.collectedAt)
    : "Update time unavailable"
  return (
    <span className="inline-flex items-center gap-1">
      {row.freshness !== "current" && <Status row={row} />}
      <IconButton aria-label={label} className="size-6">
        <InfoIcon size={14} />
      </IconButton>
    </span>
  )
}
