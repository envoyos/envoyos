/**
 * The generated `web/src/features/sharing/components/ShareList.tsx`: the active links of one note.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `ShareList.tsx` of the sharing feature.
 * @internal
 */
export const shareList = `import type { DocumentShares } from "@envoyos/sdk/Sharing"

import { ConfirmButton } from "../../../components/ConfirmButton.tsx"
import { useWrite } from "../../../hooks/useWrite.ts"
import { revokeShare } from "../atoms/sharing.ts"
import { sharingFailures } from "../model/shareForm.ts"

type Share = (typeof DocumentShares.Type)[number]

const actionNames = { preview: "read", download: "download", comment: "comment" }

function allowed(actions: Share["actions"]) {
  const names = actions.map((action) => actionNames[action])

  return names.length === 1 ? names[0] : names.slice(0, -1).join(", ") + " and " + names[names.length - 1]
}

export function ShareList({ note, shares }: { readonly note: string; readonly shares: typeof DocumentShares.Type }) {
  if (shares.length === 0) return <p>No active links.</p>

  return (
    <ul className="flex flex-col gap-3">
      {shares.map((share) => <ShareRow key={share.id} note={note} share={share} />)}
    </ul>
  )
}

function ShareRow({ note, share }: { readonly note: string; readonly share: Share }) {
  const revoke = useWrite(revokeShare(share.id), sharingFailures)

  return (
    <li className="flex flex-col gap-1 border-t pt-2 text-sm">
      <p>
        {share.live ? "Includes later edits." : "Shows this version only."} Recipients can {allowed(share.actions)}.
      </p>
      <p>
        Opened {share.uses} {share.uses === 1 ? "time" : "times"}. Ends {new Date(share.expiresAt).toLocaleString()}.
      </p>
      <p>Link ID {share.id}</p>
      {share.comments.length > 0 && (
        <details>
          <summary>Comments ({share.comments.length})</summary>
          {share.comments.map((comment, index) => <p key={index}>{comment}</p>)}
        </details>
      )}
      <ConfirmButton
        label="Revoke"
        question="Revoke this link? Recipients keep any copies they saved."
        confirm="Revoke link"
        pending={revoke.pending}
        onConfirm={() => void revoke.submit({ note })}
      />
      {revoke.failure && <p role="alert">{revoke.failure}</p>}
    </li>
  )
}
`
