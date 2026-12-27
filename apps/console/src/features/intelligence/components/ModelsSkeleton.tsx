/**
 * The models page while it loads.
 * @stability unstable
 * @since 0.0.1
 */
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { SkeletonBox } from "@envoyos/ui/skeleton"

import { CollectionSkeleton } from "../../../components/CollectionSkeleton.tsx"
import { PageColumn } from "../../../components/PageHeader.tsx"

/**
 * Keeps the two model rows and the list in place while the models load.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ModelsSkeleton() {
  return (
    <>
      <PageColumn kind="list" className="pb-3">
        <SettingsList aria-hidden="true">
          {[0, 1].map((row) => (
            <SettingsRow
              key={row}
              icon={<SkeletonBox width={16} height={16} />}
              title={<SkeletonBox width={48} height={12} />}
              hint={<SkeletonBox width={180} height={10} />}
            >
              <SkeletonBox width={288} height={32} />
            </SettingsRow>
          ))}
        </SettingsList>
      </PageColumn>
      <CollectionSkeleton />
    </>
  )
}
