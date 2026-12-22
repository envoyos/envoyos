/**
 * Collapsible example: advanced settings tucked behind one trigger in a settings card.
 * @stability unstable
 * @since 0.0.1
 */
import { useId } from "react"

import { Button } from "@envoyos/ui/button"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@envoyos/ui/collapsible"
import { Label } from "@envoyos/ui/label"
import { Switch } from "@envoyos/ui/switch"
import { toast } from "@envoyos/ui/toast"

function SettingSwitch({ title, defaultChecked }: { readonly title: string; readonly defaultChecked: boolean }) {
  const id = useId()

  return (
    <div className="flex h-12 items-center justify-between rounded-md bg-field px-3">
      <Label htmlFor={id} className="font-normal">{title}</Label>
      <Switch id={id} defaultChecked={defaultChecked} />
    </div>
  )
}

/**
 * Advanced settings tucked behind one trigger in a settings card.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function AdvancedSettings() {
  return (
    <div className="w-full max-w-[400px] rounded-lg bg-bg p-5 shadow-card dark:bg-bg-2">
      <div className="flex h-12 items-center justify-between font-medium">
        Workspace <span className="font-normal text-fg-muted">Acme</span>
      </div>
      <Collapsible className="mt-2">
        <CollapsibleTrigger>Advanced</CollapsibleTrigger>
        <CollapsiblePanel panelClassName="pt-3">
          <div className="flex flex-col gap-2 text-[15px]">
            <SettingSwitch title="Automatic backups every 15 minutes" defaultChecked />
            <SettingSwitch title="Daily summary at 08:00" defaultChecked={false} />
            <SettingSwitch title="Public project links" defaultChecked={false} />
          </div>
        </CollapsiblePanel>
      </Collapsible>
      <Button block onClick={() => toast.success("Workspace settings saved")} className="mt-4">
        Save changes
      </Button>
    </div>
  )
}
