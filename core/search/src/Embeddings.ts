const concepts = [
  /\b(?:invoice|invoices|bill|bills|receipt|receipts|payment|payments)\b/i,
  /\b(?:photo|photos|picture|pictures|image|images|photograph|photographs)\b/i,
  /\b(?:car|cars|auto|automobile|automobiles|vehicle|vehicles)\b/i,
  /\b(?:holiday|holidays|vacation|vacations|trip|trips|travel)\b/i
]

export const initialModel = "fixture-v1"

export function dimension(model: string) {
  if (model === initialModel) return 4
  if (model === "fixture-v2") return 5
  return undefined
}

export function embed(model: string, input: string) {
  const values = concepts.map((pattern) => Number(pattern.test(input)))
  if (model === "fixture-v2") values.push(Number(/\b(?:book|books|novel|novels)\b/i.test(input)))
  return values
}
