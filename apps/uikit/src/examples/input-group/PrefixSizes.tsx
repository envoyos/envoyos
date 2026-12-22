/**
 * Input group example: leading text and icons, in the small, medium and large sizes.
 * @stability unstable
 * @since 0.0.1
 */
import { GlobeIcon } from "@envoyos/ui/icons"
import { InputAddon, InputGroup, InputGroupInput, InputIcon } from "@envoyos/ui/input"

/**
 * Leading text and icons, in the small, medium and large sizes.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function PrefixSizes() {
  return (
    <div className="flex w-full max-w-96 flex-col gap-4">
      <InputGroup size="sm">
        <InputAddon>https://</InputAddon>
        <InputGroupInput placeholder="example.com" aria-label="Website, small" />
      </InputGroup>
      <InputGroup>
        <InputIcon>
          <GlobeIcon aria-hidden="true" />
        </InputIcon>
        <InputAddon>https://</InputAddon>
        <InputGroupInput placeholder="example.com" aria-label="Website" />
      </InputGroup>
      <InputGroup size="lg">
        <InputGroupInput placeholder="0.00" inputMode="decimal" className="tabular" aria-label="Amount" />
        <InputAddon>USD</InputAddon>
      </InputGroup>
    </div>
  )
}
