/**
 * Checkbox example: unchecked, checked, indeterminate, disabled and invalid.
 * @stability unstable
 * @since 0.0.1
 */
import { Checkbox } from "@envoyos/ui/checkbox"
import { Label } from "@envoyos/ui/label"

/**
 * Unchecked, checked, indeterminate, disabled and invalid.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function States() {
  return (
    <div className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3">
      <Label>
        <Checkbox />
        Unchecked
      </Label>
      <Label>
        <Checkbox defaultChecked />
        Checked
      </Label>
      <Label>
        <Checkbox defaultChecked="indeterminate" />
        Indeterminate
      </Label>
      <Label>
        <Checkbox disabled />
        Disabled
      </Label>
      <Label>
        <Checkbox disabled defaultChecked />
        Disabled and checked
      </Label>
      <Label>
        <Checkbox aria-invalid />
        Invalid
      </Label>
    </div>
  )
}
