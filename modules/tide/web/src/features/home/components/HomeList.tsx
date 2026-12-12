import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { Button } from "@envoyos/tide-ui/button"
import { Empty } from "@envoyos/tide-ui/empty"
import { ArchiveIcon, FileTextIcon, ListOrderedIcon, PenLineIcon, ReplyIcon, WavesIcon } from "lucide-react"
import { AnimatePresence } from "motion/react"
import { type ReactNode, useCallback, useMemo, useRef } from "react"
import { SuggestionRowWithMoves } from "../../../components/SuggestionRowWithMoves.tsx"
import { useCardKeys } from "../../../hooks/useCardKeys.ts"
import { type HomeOrder, type HomeTab, inOrder } from "../model/home.ts"
import { HOME_KEYS } from "../model/keys.ts"

const NOTHING = "Nothing waiting. Your agent adds suggestions when a cycle runs."

const EMPTY: Readonly<Record<HomeTab, { readonly icon: ReactNode; readonly title: string; readonly line: string }>> = {
  all: { icon: <WavesIcon />, title: "Nothing waiting", line: "Your agent adds suggestions when a cycle runs." },
  replies: { icon: <ReplyIcon />, title: "No replies waiting", line: NOTHING },
  posts: { icon: <PenLineIcon />, title: "No posts waiting", line: NOTHING },
  threads: { icon: <ListOrderedIcon />, title: "No threads waiting", line: NOTHING },
  long: { icon: <FileTextIcon />, title: "No long form waiting", line: NOTHING },
  kept: {
    icon: <ArchiveIcon />,
    title: "Nothing kept",
    line: "Keep a suggestion for later and it waits here. Kept posts also wait in the Calendar's tray."
  }
}

/**
 * The suggestions of one tab in one calm column, like X's timeline, in the order picked. J and K move between them;
 * O, P, L, D, E, N and S act on the one in focus.
 */
export function HomeList({ accounts, suggestions, tab, othersWaiting, order, timeZone, onShowAll }: {
  readonly accounts: ReadonlyMap<string, Account>
  readonly suggestions: ReadonlyArray<Suggestion>
  readonly tab: HomeTab
  /** Whether other tabs hold something, so an empty tab offers to show everything. */
  readonly othersWaiting: boolean
  readonly order: HomeOrder
  readonly timeZone: string
  readonly onShowAll: (tab: HomeTab) => void
}) {
  const list = useRef<HTMLDivElement>(null)
  useCardKeys(list, HOME_KEYS)
  const shown = useMemo(() => inOrder(suggestions, order), [order, suggestions])
  const showAll = useCallback(() => onShowAll("all"), [onShowAll])
  const empty = EMPTY[tab]

  return (
    <div ref={list} className="-mx-4 flex flex-col">
      <AnimatePresence initial={false}>
        {shown.map((suggestion) => {
          const account = accounts.get(suggestion.accountId)
          return account === undefined ? null : (
            <SuggestionRowWithMoves
              key={suggestion.id}
              suggestion={suggestion}
              account={account}
              timeZone={timeZone}
              shortcuts
            />
          )
        })}
      </AnimatePresence>
      {shown.length > 0 ? null : (
        <Empty
          icon={empty.icon}
          title={empty.title}
          description={empty.line}
          className="py-16"
          {...(tab === "all" || !othersWaiting
            ? {}
            : { actions: <Button variant="secondary" onClick={showAll}>Show everything</Button> })}
        />
      )}
    </div>
  )
}
