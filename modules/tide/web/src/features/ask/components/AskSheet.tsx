import { useAtom, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@envoyos/tide-ui/sheet"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useCallback, useState } from "react"
import { useMediaQuery } from "usehooks-ts"
import { accountsAtom, scopedAccountsAtom } from "../../../atoms/accounts.ts"
import { type AskOpening, askSheetAtom } from "../../../atoms/askSheet.ts"
import { AppMark } from "../../../components/Brand.tsx"
import { appName } from "../../../lib/identity.ts"
import { AskConversation } from "./AskConversation.tsx"

const NO_ACCOUNTS: ReadonlyArray<Account> = []

/**
 * Ask tide, in a sheet mounted once for every screen: from the right on a desktop, from the bottom on a phone. It
 * opens through `askSheetAtom`, on a new conversation (about a post, for an account) or a past one.
 */
export function AskSheet() {
  const [opening, setOpening] = useAtom(askSheetAtom)
  const accounts = useAtomValue(accountsAtom)
  const scoped = useAtomValue(scopedAccountsAtom)
  const phone = useMediaQuery("(max-width: 639px)")
  // The last opening stays drawn while the sheet slides away; each new one starts a conversation afresh.
  const [shown, setShown] = useState<{ readonly opening: AskOpening; readonly key: number } | null>(null)
  if (opening !== null && opening !== shown?.opening) setShown({ opening, key: (shown?.key ?? 0) + 1 })

  const change = useCallback((open: boolean) => {
    if (!open) setOpening(null)
  }, [setOpening])

  const all = AsyncResult.isSuccess(accounts) ? accounts.value : NO_ACCOUNTS
  const fallback = AsyncResult.isSuccess(scoped) ? scoped.value[0]?.id ?? null : null

  return (
    <Sheet open={opening !== null} onOpenChange={change} side={phone ? "bottom" : "right"}>
      <SheetContent size="lg" className="flex flex-col bg-bg data-[side=bottom]:h-[calc(90dvh-8px)]">
        <SheetHeader className="ps-4 pb-5 sm:ps-5">
          <SheetTitle className="flex items-center gap-2 text-[18px] font-bold">
            <AppMark className="text-accent" /> Ask {appName}
          </SheetTitle>
        </SheetHeader>
        {shown === null ?
          null :
          <AskConversation key={shown.key} opening={shown.opening} accounts={all} defaultAccount={fallback} />}
      </SheetContent>
    </Sheet>
  )
}
