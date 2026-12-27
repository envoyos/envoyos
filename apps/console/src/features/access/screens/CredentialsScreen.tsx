/**
 * Encrypted keys and sign-ins the workspace stores, without their values.
 * @stability unstable
 * @since 0.0.1
 */
import { buttonVariants } from "@envoyos/ui/button"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { credentialsAtom } from "../atoms/access.ts"
import { credentialList } from "../components/accessListings.tsx"
import { AccessSkeleton } from "../components/AccessSkeleton.tsx"

/**
 * Lists the saved credentials with what uses them.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CredentialsScreen() {
  const { view, href } = useScreen()

  return (
    <QueryState atom={credentialsAtom(view.before)} name="credentials" pending={<AccessSkeleton />}>
      {(page) => (
        <ResourceList
          listing={credentialList}
          rows={page.items}
          next={page.next}
          toolbar={page.items.length > 0 && (
            <a className={buttonVariants({ variant: "secondary" })} href={href("accounts")}>Connected accounts</a>
          )}
        />
      )}
    </QueryState>
  )
}
