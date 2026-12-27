/**
 * Opens "Confirm it's you" on the current page when a request needs a recent sign-in.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRef, useAtomValue } from "@effect/atom-react"
import { confirmationAtom, settle } from "@envoyos/client/Confirmation"
import type { ConfirmAtoms } from "@envoyos/client/ConfirmAtoms"
import { lazy, Suspense, useEffect } from "react"

// Few visits need it, so the dialog and its form stay out of the first download.
const ConfirmDialog = lazy(() => import("./ConfirmDialog.tsx").then((module) => ({ default: module.ConfirmDialog })))

/**
 * Mount once per page, inside the registry whose requests it answers for. Confirming sends the waiting requests
 * again, and closing the dialog lets them fail.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ConfirmIdentity({ atoms }: { readonly atoms: ConfirmAtoms }) {
  const state = useAtomValue(confirmationAtom)
  const { question } = useAtomRef(state)

  useEffect(() => {
    state.set({ mounted: true, question: null })

    return () => {
      settle(state, false)
      state.set({ mounted: false, question: null })
    }
  }, [state])

  return question && (
    <Suspense fallback={null}>
      <ConfirmDialog atoms={atoms} onClose={(confirmed) => settle(state, confirmed)} />
    </Suspense>
  )
}
