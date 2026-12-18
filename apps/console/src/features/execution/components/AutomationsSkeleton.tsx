import { Button } from "@envoyos/ui/button"
import { HistoryIcon, PlusIcon, Workflow } from "@envoyos/ui/icons"
import { Skeleton } from "@envoyos/ui/skeleton"
import { ApplicationPanel } from "../../../components/ApplicationPanel.tsx"

/** @internal */
export function AutomationsSkeleton() {
  return (
    <div className="mx-auto grid w-full min-w-0 max-w-5xl gap-4 p-3 @min-[720px]:p-[22px]">
      <ApplicationPanel
        icon={Workflow}
        title="Rules"
        action={
          <Button disabled>
            <PlusIcon />New automation
          </Button>
        }
      >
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
    </div>
  )
}
