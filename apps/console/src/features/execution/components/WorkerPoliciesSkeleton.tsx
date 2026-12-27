/**
 * The background jobs section while it loads.
 * @stability unstable
 * @since 0.0.1
 */
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Skeleton } from "@envoyos/ui/skeleton"

/**
 * The background jobs section while it loads, with the same rows as the loaded list.
 * @internal
 */
export function WorkerPoliciesSkeleton() {
  return (
    <div className="px-3 pb-6 @min-[720px]:px-[22px]">
      <SettingsList title="Background jobs by app">
        <Skeleton id="queue-workers" loading label="Loading background jobs">
          <div className="divide-y divide-divider">
            {["Application", "Workspace"].map((name) => (
              <SettingsRow key={name} title={name} hint="2 at once, any time">
                <span className="h-7 text-xs">Edit</span>
              </SettingsRow>
            ))}
          </div>
        </Skeleton>
      </SettingsList>
    </div>
  )
}
