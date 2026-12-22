/**
 * The generated `web/src/components/LoadFailure.tsx`: a read that failed, with a retry in the same place.
 * @stability unstable
 * @since 0.0.1
 */
import { button, imports } from "../Imports.ts"

/**
 * The generated shared `LoadFailure.tsx`. With `system`, it uses the `@envoyos/ui` kit.
 * @internal
 */
export const loadFailure = (system: boolean) => {
  const { external, local } = button(system, "./")

  return imports([external], [local && local.replace("./components/", "./")]) +
    `
export function LoadFailure({ message, onRetry }: { readonly message: string; readonly onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2">
      <p>{message}</p>
      <Button variant="secondary" onClick={onRetry}>Try again</Button>
    </div>
  )
}
`
}
