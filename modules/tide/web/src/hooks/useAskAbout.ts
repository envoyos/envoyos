import { useAtomSet } from "@effect/atom-react/Hooks"
import type { AccountId, XPostId } from "@envoyos/tide-domain/Ids"
import { useCallback } from "react"
import { askSheetAtom } from "../atoms/askSheet.ts"

/** Opens Ask tide on a new conversation about a captured post, for an account when given. */
export function useAskAbout(postId: XPostId, account?: AccountId): () => void {
  const open = useAtomSet(askSheetAtom)
  return useCallback(
    () => open({ _tag: "New", subject: { _tag: "Post", postId }, ...(account === undefined ? {} : { account }) }),
    [account, open, postId]
  )
}
