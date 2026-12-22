/**
 * Input group example: invalid, disabled, read-only and overflowing input groups.
 * @stability unstable
 * @since 0.0.1
 */
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { AtSignIcon, SearchIcon } from "@envoyos/ui/icons"
import { InputAddon, InputGroup, InputGroupInput, InputIcon } from "@envoyos/ui/input"
import { InputClear } from "@envoyos/ui/search-field"

/**
 * Invalid, disabled, read-only and overflowing input groups.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function States() {
  return (
    <div className="grid w-full max-w-[560px] grid-cols-1 gap-5 sm:grid-cols-2">
      <Field invalid>
        <FieldLabel>Username</FieldLabel>
        <InputGroup>
          <InputAddon>@</InputAddon>
          <InputGroupInput defaultValue="mira okafor" />
          <InputClear />
        </InputGroup>
        <FieldError>Usernames can't contain spaces</FieldError>
      </Field>
      <Field disabled>
        <FieldLabel>Disabled</FieldLabel>
        <InputGroup>
          <InputAddon>@</InputAddon>
          <InputGroupInput defaultValue="admin" />
        </InputGroup>
      </Field>
      <Field>
        <FieldLabel>Read-only</FieldLabel>
        <InputGroup>
          <InputIcon>
            <AtSignIcon aria-hidden="true" />
          </InputIcon>
          <InputGroupInput readOnly defaultValue="ana" />
        </InputGroup>
      </Field>
      <Field>
        <FieldLabel>Long value with clear</FieldLabel>
        <InputGroup>
          <InputIcon>
            <SearchIcon aria-hidden="true" />
          </InputIcon>
          <InputGroupInput defaultValue="design tokens spacing scale radius typography motion" />
          <InputClear />
        </InputGroup>
      </Field>
    </div>
  )
}
