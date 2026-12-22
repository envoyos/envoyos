import { AppIdentities, AppLabel } from "@envoyos/react-host/AppLabel"
import { useFormat } from "@envoyos/ui/format-provider"
import { IconButton } from "@envoyos/ui/icon-button"
import { InfoIcon } from "@envoyos/ui/icons"
import { Predicate } from "effect"
import { use } from "react"
import { useScreen } from "../hooks/useScreen.ts"
import type { DisplayRecord } from "../lib/displayRecord.ts"
import { display } from "../lib/displayValue.ts"
import { destinations } from "./RecordProperties.tsx"
import { Status } from "./Status.tsx"

/** @stability unstable */
export function AppLink({ app }: { app: string }) {
  const { href } = useScreen()
  const slug = use(AppIdentities).get(app)?.slug ?? app
  if (app === "system") return <AppLabel app={app} />
  return (
    <a
      className="relative z-10 inline-flex min-w-0 max-w-full align-middle hover:text-fg hover:underline underline-offset-2"
      href={href("applications", slug)}
    >
      <AppLabel app={app} />
    </a>
  )
}

/** @internal */
export function notificationTarget(resource: unknown) {
  if (!Predicate.isObject(resource) || typeof resource.type !== "string" || typeof resource.id !== "string") return
  const page = destinations.get(resource.type)
  if (page) return { page, id: resource.id }
}

/** @stability unstable */
export function SampleStatus({ row, details }: { row: DisplayRecord; details?: string }) {
  const format = useFormat()
  const label = typeof row.collectedAt === "number"
    ? "Last updated " + display("at", row.collectedAt, format)
    : "Update time unavailable"
  return (
    <span className="inline-flex items-center gap-1">
      {row.freshness !== "current" && <Status row={row} />}
      <IconButton aria-label={details ? label + ". " + details : label} className="size-6">
        <InfoIcon size={14} />
      </IconButton>
    </span>
  )
}
