/**
 * Switch example: every size on and off, and the disabled states.
 * @stability unstable
 * @since 0.0.1
 */
import { Label } from "@envoyos/ui/label"
import { Switch } from "@envoyos/ui/switch"

/**
 * Every size on and off, and the disabled states.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Sizes() {
  return (
    <div className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3">
      <Label>
        <Switch size="sm" defaultChecked />
        Small
      </Label>
      <Label>
        <Switch defaultChecked />
        Medium
      </Label>
      <Label>
        <Switch size="lg" defaultChecked />
        Large
      </Label>
      <Label>
        <Switch size="sm" />
        Small, off
      </Label>
      <Label>
        <Switch />
        Medium, off
      </Label>
      <Label>
        <Switch size="lg" />
        Large, off
      </Label>
      <Label>
        <Switch disabled />
        Disabled
      </Label>
      <Label>
        <Switch disabled defaultChecked />
        Disabled and on
      </Label>
    </div>
  )
}
