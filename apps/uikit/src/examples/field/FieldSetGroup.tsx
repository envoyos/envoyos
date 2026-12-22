/**
 * Field example: related fields grouped under a legend.
 * @stability unstable
 * @since 0.0.1
 */
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { Switch } from "@envoyos/ui/switch"

/**
 * Related fields grouped under a legend.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function FieldSetGroup() {
  return (
    <FieldSet className="w-full max-w-96">
      <FieldLegend>Profile</FieldLegend>
      <FieldGroup>
        <Field>
          <FieldLabel>Username</FieldLabel>
          <Input defaultValue="priya" />
        </Field>
        <Field>
          <FieldLabel>Display name</FieldLabel>
          <Input defaultValue="Priya Nair" />
        </Field>
        <Field>
          <FieldLabel>
            Weekly summary
            <Switch defaultChecked aria-label="Weekly summary" />
          </FieldLabel>
          <FieldDescription>A Monday email with activity across your projects.</FieldDescription>
        </Field>
      </FieldGroup>
    </FieldSet>
  )
}
