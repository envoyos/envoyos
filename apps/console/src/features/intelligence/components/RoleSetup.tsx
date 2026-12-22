/**
 * Links that finish a role's setup: providers, profiles and budgets.
 * @stability unstable
 * @since 0.0.1
 */
import type { profile } from "@envoyos/protocol/ai/Profiles"

import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * Links to finish a role's setup: providers and profiles while no profile is enabled, and the app's budgets.
 * @internal
 */
export function RoleSetup({ app, profiles }: { app: string; profiles: ReadonlyArray<typeof profile.Type> }) {
  const { href } = useScreen()

  return (
    <div className="flex flex-wrap gap-4 text-xs font-medium text-fg-muted [&_a]:rounded [&_a:hover]:text-fg">
      {!profiles.some((item) => item.enabled) && (
        <>
          <a className="focus-ring" href={href("providers")}>Providers</a>
          <a className="focus-ring" href={href("models")}>Set up a profile</a>
        </>
      )}
      <a className="focus-ring" href={href("budgets") + "&app=" + encodeURIComponent(app)}>View budgets</a>
    </div>
  )
}
