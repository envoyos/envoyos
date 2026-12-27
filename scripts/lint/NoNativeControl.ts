/**
 * Lint rule for the interface rule that every control comes from the UI kit.
 * @stability unstable
 * @since 0.0.1
 */
import type { CreateRule, ESTree, Visitor } from "@oxlint/plugins"

const elements: Readonly<Record<string, string>> = {
  select: "Select",
  details: "Disclosure or Collapsible",
  textarea: "Textarea",
  progress: "Progress",
  meter: "Meter",
  NativeSelect: "Select"
}

const inputs: Readonly<Record<string, string>> = {
  checkbox: "Checkbox or Switch",
  color: "ColorPicker",
  date: "DatePicker",
  "datetime-local": "DatePicker and TimePicker",
  file: "FileInput",
  month: "DatePicker",
  number: "NumberInput",
  radio: "RadioGroup",
  range: "Slider",
  time: "TimePicker",
  week: "DatePicker"
}

/**
 * Rejects the browser's own selects, disclosures, date and number fields in an app's interface. They ignore the theme
 * and look different on every device. The kit wraps the ones it needs.
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
const rule: CreateRule = {
  meta: {
    type: "problem",
    docs: { description: "Disallow native form controls in app interfaces" },
    messages: { control: "Use {{kit}} from the UI kit instead of {{native}}." }
  },
  create(context) {
    return {
      JSXOpeningElement(node: ESTree.JSXOpeningElement) {
        if (node.name.type !== "JSXIdentifier") return

        const name = node.name.name
        const kit = Object.hasOwn(elements, name) ? elements[name] : undefined

        if (kit) context.report({ node, messageId: "control", data: { kit, native: "<" + name + ">" } })
        if (name !== "input" && name !== "Input" && name !== "InputGroupInput") return

        for (const attribute of node.attributes) {
          if (attribute.type !== "JSXAttribute" || attribute.name.name !== "type") continue
          if (attribute.value?.type !== "Literal" || typeof attribute.value.value !== "string") continue

          const type = attribute.value.value
          const field = Object.hasOwn(inputs, type) ? inputs[type] : undefined

          if (field) {
            context.report({ node, messageId: "control", data: { kit: field, native: "type=\"" + type + "\"" } })
          }
        }
      }
    } as Visitor
  }
}

export default rule
