/**
 * People invited to the workspace and what each of them can use.
 * @stability unstable
 * @since 0.0.1
 */
import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { guestsAtom } from "../atoms/access.ts"
import { guestList } from "../components/accessListings.tsx"
import { AccessSkeleton } from "../components/AccessSkeleton.tsx"
import { InviteMember } from "../components/InviteMember.tsx"

/**
 * Lists the members and invites new ones.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function GuestsScreen() {
  const { view } = useScreen()

  return (
    <QueryState atom={guestsAtom(view.before)} name="members" pending={<AccessSkeleton />}>
      {(page) => <ResourceList listing={guestList} rows={page.items} next={page.next} toolbar={<InviteMember />} />}
    </QueryState>
  )
}
