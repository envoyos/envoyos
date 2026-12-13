/**
 * Model access and token limits.
 * @stability unstable
 * @since 0.0.1
 */
import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { ModelSetup } from "../components/ModelSetup.tsx"

/**
 * Inspect the current revision without disclosing vault references.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ModelsScreen() {
  const screen = useScreen()

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
        <h2 className="font-semibold">Model profiles</h2>
        <ModelSetup />
      </div>
      <Collection {...screen} />
    </>
  )
}
