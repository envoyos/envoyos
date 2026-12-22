/**
 * Installed app identities for the shell, app pickers and app filters.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { applicationsAtom } from "../features/platform/atoms/applications.ts"

/**
 * Every app, the installed apps the owner can open, and each installed app's identity by slug and by installation
 * ID.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useInstalledApps() {
  const applications = useAtomValue(applicationsAtom)
  const refresh = useAtomRefresh(applicationsAtom)
  const installed = Option.getOrElse(AsyncResult.value(applications), () => []).flatMap((row) =>
    row.installation ? [row.installation] : []
  )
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

  return { applications, available, identities, refresh }
}
