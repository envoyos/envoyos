/**
 * Input group example: a read-only invite link with a copy button inside.
 * @stability unstable
 * @since 0.0.1
 */
import { CopyButton } from "@envoyos/ui/copy-button"
import { Field, FieldDescription, FieldLabel } from "@envoyos/ui/field"
import { LinkIcon } from "@envoyos/ui/icons"
import { InputGroup, InputGroupInput, InputIcon } from "@envoyos/ui/input"

const INVITE_LINK = "https://app.example.com/join/8f2c41d0"

/**
 * A read-only invite link with a copy button inside.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function ShareLink() {
  return (
    <Field className="max-w-[440px]">
      <FieldLabel>Invite link</FieldLabel>
      <InputGroup className="pe-1">
        <InputIcon>
          <LinkIcon aria-hidden="true" />
        </InputIcon>
        <InputGroupInput readOnly value={INVITE_LINK} className="text-fg-muted" />
        <CopyButton value={INVITE_LINK} label="Copy" variant="outline" size="md" className="rounded-[10px]" />
      </InputGroup>
      <FieldDescription>Anyone with the link can join as a member until Friday.</FieldDescription>
    </Field>
  )
}
