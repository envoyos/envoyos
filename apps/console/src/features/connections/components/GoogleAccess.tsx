/**
 * Choose what to ask Google for: the products, and whether apps may change things in them.
 * @stability unstable
 * @since 0.0.1
 */
import type { Requirement } from "@envoyos/protocol/Integrations"
import { Checkbox } from "@envoyos/ui/checkbox"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"

import { accessLabels, type AccessLevel } from "../model/access.ts"
import { googleOperations, googleProducts, productsOf } from "../model/googleAccess.ts"
import type { ToolOperation } from "../model/toolOperation.ts"
import { ActionList } from "./ActionList.tsx"

/**
 * The products and level behind `value`, a list of operations. An app's `requirement` shows as a fixed list instead,
 * with a checkbox for each thing it can do without.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function GoogleAccess({ operations, requirement, value, change }: {
  operations: ReadonlyArray<ToolOperation>
  requirement: typeof Requirement.Type | undefined
  value: ReadonlyArray<string>
  change: (operations: ReadonlyArray<string>) => void
}) {
  if (requirement) {
    return (
      <ActionList
        operations={operations}
        names={[...requirement.operations, ...requirement.optionalOperations ?? []]}
        required={requirement.operations}
        value={value}
        change={change}
      />
    )
  }

  const products = productsOf(value)
  const level: AccessLevel = operations.some((item) => item.risk !== "read" && value.includes(item.name))
    ? "change"
    : "read"

  return (
    <>
      <fieldset className="min-w-0">
        <legend className="mb-1.5">What apps may use</legend>
        <div className="grid grid-cols-3 gap-1.5">
          {googleProducts.map(({ id, name }) => (
            <label
              key={id}
              className="flex h-8 min-w-0 cursor-pointer items-center gap-2 rounded-lg border border-hairline bg-panel px-2.5 hover:bg-hover"
            >
              <Checkbox
                checked={products.includes(id)}
                onCheckedChange={(checked) =>
                  change(googleOperations(
                    operations,
                    checked ? [...products, id] : products.filter((item) => item !== id),
                    level
                  ))}
              />
              <span className="truncate">{name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <SegmentedControl
        block
        aria-label="What apps may do in Google"
        value={level}
        onValueChange={(next) => change(googleOperations(operations, products, next === "change" ? "change" : "read"))}
      >
        <SegmentedControlItem value="read">{accessLabels.read}</SegmentedControlItem>
        <SegmentedControlItem value="change">{accessLabels.change}</SegmentedControlItem>
      </SegmentedControl>
    </>
  )
}
