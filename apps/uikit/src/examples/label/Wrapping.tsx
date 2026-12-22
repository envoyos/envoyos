/**
 * Label example: labels that wrap their checkbox or switch, so pressing the text toggles it.
 * @stability unstable
 * @since 0.0.1
 */
import { Checkbox } from "@envoyos/ui/checkbox"
import { Label } from "@envoyos/ui/label"
import { Switch } from "@envoyos/ui/switch"

/**
 * Labels that wrap their checkbox or switch, so pressing the text toggles it.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Wrapping() {
  return (
    <div className="flex flex-col gap-4">
      <Label>
        <Checkbox defaultChecked />
        Email me product updates
      </Label>
      <Label>
        <Switch />
        Pause notifications
      </Label>
      <Label>
        <Checkbox disabled defaultChecked />
        Locked while a payment is pending
      </Label>
      <Label>
        <Switch disabled />
        Disabled switch
      </Label>
    </div>
  )
}
