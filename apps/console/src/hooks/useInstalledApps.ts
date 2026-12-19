import { Installed } from "@envoyos/api/Installations"
import { useQuery } from "@envoyos/react/Requests"
import { Schema } from "effect"

import type { bind } from "../lib/atomRegistry.ts"

/** @internal */
export function useInstalledApps(operator: ReturnType<typeof bind>) {
  const applications =
    useQuery(operator.list({ page: "applications", id: "", before: "", mode: "all", since: "1h" })).result
  const installed = applications._tag === "Success"
    ? applications.value.map((row) => row.installation).filter(Schema.is(Installed))
    : []
  const available = installed.filter((app) => app.web && app.status === "active" && app.healthy)
  const identities = new Map<
    string,
    { slug: string; name: string; origin: string | undefined; icon: string | undefined }
  >(
    installed.flatMap((app) => {
      const identity = {
        slug: app.slug,
        name: app.name,
        origin: available.includes(app) ? app.origin : undefined,
        icon: app.icon
      }
      return [[app.slug, identity] as const, [app.id, identity] as const]
    })
  )
  return { applications, available, identities }
}
