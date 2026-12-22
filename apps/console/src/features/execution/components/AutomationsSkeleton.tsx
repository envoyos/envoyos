/**
 * The automations page while it loads.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { HistoryIcon, PlusIcon, Workflow } from "@envoyos/ui/icons"
import { Skeleton } from "@envoyos/ui/skeleton"

import { ApplicationPanel } from "../../../components/ApplicationPanel.tsx"
import { PageColumn, PageHeader } from "../../../components/PageHeader.tsx"

/**
 * The automations page header and panels while the inventory loads.
 * @internal
 */
export function AutomationsSkeleton() {
  return (
    <PageColumn kind="panels" className="grid gap-4 pb-16">
      <PageHeader
        actions={
          <Button disabled>
            <PlusIcon />New automation
          </Button>
        }
      />
      <ApplicationPanel icon={Workflow} title="Rules">
        <Skeleton loading label="Loading rules">
          <div className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="mr-auto">
              <p className="font-medium">Automation name and status</p>
            </div>
            <Button disabled>Pause</Button>
            <Button disabled>Edit rule</Button>
          </div>
        </Skeleton>
      </ApplicationPanel>
      <ApplicationPanel icon={HistoryIcon} title="Recent runs">
        <Skeleton loading label="Loading recent runs">
          <div className="flex h-[52px] items-center px-4">
            <p>Automation name and outcome</p>
          </div>
        </Skeleton>
      </ApplicationPanel>
    </PageColumn>
  )
}
