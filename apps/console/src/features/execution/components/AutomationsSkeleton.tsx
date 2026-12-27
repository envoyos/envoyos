/**
 * The automations page while it loads.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { HistoryIcon, PlusIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Skeleton, SkeletonBox } from "@envoyos/ui/skeleton"

import { ApplicationPanel } from "../../../components/ApplicationPanel.tsx"
import { PageColumn, PageHeader } from "../../../components/PageHeader.tsx"

/**
 * The automations page header, rules and runs while the inventory loads.
 * @internal
 */
export function AutomationsSkeleton() {
  return (
    <PageColumn kind="panels" className="grid gap-6 pb-16">
      <PageHeader
        actions={
          <Button disabled>
            <PlusIcon />New automation
          </Button>
        }
      />
      <SettingsList>
        <Skeleton loading label="Loading automations">
          <SettingsRow
            icon={<SkeletonBox width={16} height={16} />}
            title="The name of an automation"
            hint="When something happens in an app, do the next thing."
          >
            <Button size="sm" variant="secondary" disabled>Edit</Button>
          </SettingsRow>
        </Skeleton>
      </SettingsList>
      <ApplicationPanel icon={HistoryIcon} title="Recent runs">
        <Skeleton loading label="Loading recent runs">
          <div className="flex min-h-[52px] items-center px-4 text-[13px]">
            <p>Automation name and outcome</p>
          </div>
        </Skeleton>
      </ApplicationPanel>
    </PageColumn>
  )
}
