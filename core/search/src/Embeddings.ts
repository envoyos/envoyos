/**
 * Fixed concept vectors for exercising model changes without an external provider. The concept hits are padded with
 * zeros to a supported vector size, which leaves every cosine distance unchanged.
 *
 * @stability unstable
 * @since 0.0.1
 */
const concepts = [
  /\b(?:invoice|invoices|bill|bills|receipt|receipts|payment|payments)\b/i,
  /\b(?:photo|photos|picture|pictures|image|images|photograph|photographs)\b/i,
  /\b(?:car|cars|auto|automobile|automobiles|vehicle|vehicles)\b/i,
  /\b(?:holiday|holidays|vacation|vacations|trip|trips|travel)\b/i
]

/**
 * Fixture model used before the first explicit activation.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const initialModel = "fixture-v1"

/**
 * Returns the expected vector length, or `undefined` for an unknown model.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export function dimension(model: string) {
  if (model === initialModel) return 384
  if (model === "fixture-v2") return 768
  return undefined
}

/**
 * Encodes fixture word groups for deterministic ranking tests without a model provider.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export function embed(model: string, input: string) {
  const values = concepts.map((pattern) => Number(pattern.test(input)))
  if (model === "fixture-v2") values.push(Number(/\b(?:book|books|novel|novels)\b/i.test(input)))
  return [...values, ...Array<number>((dimension(model) ?? values.length) - values.length).fill(0)]
}
