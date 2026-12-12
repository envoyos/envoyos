import { useAtomValue } from "@effect/atom-react/Hooks"
import type { ConversationId } from "@envoyos/tide-domain/Ids"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useMemo } from "react"
import { accountsAtom } from "../../../atoms/accounts.ts"
import { AskConversation } from "../components/AskConversation.tsx"

const EMPTY: ReadonlyArray<never> = []

export function ConversationScreen({ id }: { readonly id: ConversationId }) {
  const opening = useMemo(() => ({ _tag: "Past", id } as const), [id])
  const accounts = useAtomValue(accountsAtom)
  return (
    <section className="mx-auto flex h-[calc(100dvh-env(safe-area-inset-top))] w-full max-w-3xl flex-col border-divider md:border-x max-md:h-[calc(100dvh-env(safe-area-inset-top)-3.25rem-env(safe-area-inset-bottom))]">
      <AskConversation
        page
        opening={opening}
        accounts={AsyncResult.isSuccess(accounts) ? accounts.value : EMPTY}
        defaultAccount={null}
      />
    </section>
  )
}
