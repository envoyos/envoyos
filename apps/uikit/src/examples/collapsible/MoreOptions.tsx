/**
 * Collapsible example: a Disclosure that keeps rare options out of the way.
 * @stability unstable
 * @since 0.0.1
 */
import { Disclosure } from "@envoyos/ui/collapsible"
import { Field, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"

/**
 * Rare options behind one quiet line.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function MoreOptions() {
  return (
    <div className="grid w-full max-w-[400px] gap-4">
      <Field>
        <FieldLabel>Name</FieldLabel>
        <Input defaultValue="Family photos" />
      </Field>
      <Disclosure label="More options">
        <Field>
          <FieldLabel>Region</FieldLabel>
          <Input defaultValue="eu-west-1" />
        </Field>
      </Disclosure>
    </div>
  )
}
