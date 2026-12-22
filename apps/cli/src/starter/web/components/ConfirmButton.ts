/**
 * The generated `web/src/components/ConfirmButton.tsx`: a destructive action that asks once more in place.
 * @stability unstable
 * @since 0.0.1
 */
import { button, imports } from "../Imports.ts"

/**
 * The generated shared `ConfirmButton.tsx`. With `system`, it uses the `@envoyos/ui` kit.
 * @internal
 */
export const confirmButton = (system: boolean) => {
  const { external, local } = button(system, "./")

  return imports([external, "import { useState } from \"react\""], [local && local.replace("./components/", "./")]) +
    `
// The question names what happens, so the person confirms the consequence and not only the button.
export function ConfirmButton({ label, question, confirm, pending, onConfirm }: {
  readonly label: string
  readonly question: string
  readonly confirm: string
  readonly pending: boolean
  readonly onConfirm: () => void
}) {
  const [asking, setAsking] = useState(false)

  if (!asking) {
    return <Button variant="secondary" onClick={() => setAsking(true)}>{label}</Button>
  }

  return (
    <div role="group" aria-label={question} className="flex flex-wrap items-center gap-2">
      <p className="text-sm">{question}</p>
      <Button variant="danger" loading={pending} onClick={onConfirm}>{confirm}</Button>
      <Button variant="ghost" disabled={pending} onClick={() => setAsking(false)}>Cancel</Button>
    </div>
  )
}
`
}
