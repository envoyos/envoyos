/**
 * The tool only Ask has: showing angles as cards.
 *
 * @since 0.0.1
 */
import * as Tool from "effect/ai/Tool"
import * as Schema from "effect/Schema"
import { AngleInput } from "../ask/Angles.ts"

/**
 * `angles_show`: shows 2 or 3 angles as cards the owner can use, keep or edit. No side effects.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const AnglesShow = Tool.make("angles_show", {
  description: "Show 1 to 3 angles as cards the owner can use, keep or edit. Changes nothing. Call it first.",
  parameters: Schema.Struct({
    angles: Schema.Array(AngleInput).check(Schema.isMinLength(1), Schema.isMaxLength(3))
  }),
  success: Schema.Struct({ shown: Schema.Int })
})
