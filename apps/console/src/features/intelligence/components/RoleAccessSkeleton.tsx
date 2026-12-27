/**
 * The AI access page while it loads.
 * @stability unstable
 * @since 0.0.1
 */
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { SkeletonBox } from "@envoyos/ui/skeleton"

import { PageColumn } from "../../../components/PageHeader.tsx"

/**
 * Keeps the app filter and two apps with their tasks in place.
 * @internal
 */
export function RoleAccessSkeleton() {
  return (
    <PageColumn kind="form" className="grid gap-6">
      <span role="status" className="sr-only">Loading AI access</span>
      <SkeletonBox width="min(224px,100%)" height={32} />
      {[2, 1].map((tasks) => (
        <SettingsList key={tasks} aria-hidden="true" title={<SkeletonBox width={72} height={12} />}>
          {Array.from({ length: tasks }, (_, task) => (
            <SettingsRow key={task} title={<SkeletonBox width={140} height={12} />}>
              <SkeletonBox width={288} height={32} />
              <SkeletonBox width={28} height={28} radius={14} />
            </SettingsRow>
          ))}
        </SettingsList>
      ))}
    </PageColumn>
  )
}
