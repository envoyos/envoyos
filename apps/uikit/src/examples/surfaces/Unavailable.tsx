/**
 * Control states example: disabled, loading and mixed controls side by side.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { Label } from "@envoyos/ui/label"
import { Switch } from "@envoyos/ui/switch"

/**
 * Disabled, loading and mixed controls side by side.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Unavailable() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <Button disabled>Disabled</Button>
      <Button loading>Saving</Button>
      <Button variant="secondary" disabled>
        Unavailable
      </Button>
      <Label>
        <Checkbox defaultChecked="indeterminate" />
        Mixed
      </Label>
      <Label>
        <Switch disabled />
        Disabled switch
      </Label>
    </div>
  )
}
