import { useAtomValue } from "@effect/atom-react/Hooks"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import type { SmartList } from "@envoyos/tide-domain/people/SmartLists"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import {
  ArrowLeftRightIcon,
  BookOpenIcon,
  HeartIcon,
  HistoryIcon,
  MessageCircleIcon,
  SparklesIcon,
  StarIcon,
  TrendingUpIcon,
  UserMinusIcon,
  UserPlusIcon
} from "lucide-react"
import { useCallback } from "react"
import { waitingAtom } from "../../../atoms/waiting.ts"
import { ChoiceSelect } from "../../../components/ChoiceSelect.tsx"
import { listFirstPageAtom } from "../atoms/people.ts"
import { countLabel, GROUPS, type PeopleTab, TABS } from "../model/lists.ts"

const icons = {
  waiting: MessageCircleIcon,
  engagesUnanswered: HeartIcon,
  goingCold: HistoryIcon,
  innerCircle: StarIcon,
  mutuals: ArrowLeftRightIcon,
  readNotEngaged: BookOpenIcon,
  newFollowers: UserPlusIcon,
  notableFollowers: SparklesIcon,
  rising: TrendingUpIcon,
  unfollowed: UserMinusIcon
}
const labels = new Map(TABS)
interface Props {
  readonly account: AccountId
  readonly selected: PeopleTab
  readonly onSelect: (list: PeopleTab) => void
  readonly searching: boolean
}
function ListCount({ account, list }: { readonly account: AccountId; readonly list: SmartList }) {
  const page = useAtomValue(listFirstPageAtom(account, list))
  return AsyncResult.isSuccess(page) ? countLabel(page.value) : ""
}
function WaitingCount({ account }: { readonly account: AccountId }) {
  const waiting = useAtomValue(waitingAtom(account))
  return AsyncResult.isSuccess(waiting) ? String(waiting.value.length) : ""
}
function Item({ account, selected, onSelect, list, searching }: Props & { readonly list: PeopleTab }) {
  const pick = useCallback(() => onSelect(list), [onSelect, list])
  const Icon = icons[list]
  return (
    <button
      type="button"
      onClick={pick}
      aria-current={!searching && selected === list ? "page" : undefined}
      className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-start text-[14px] font-medium outline-none focus-ring hover:bg-field aria-[current=page]:bg-field aria-[current=page]:font-semibold"
    >
      <Icon className="size-[18px] shrink-0" aria-hidden="true" />
      {labels.get(list)}
      <span className="ms-auto text-[13px] text-fg-muted tabular">
        {list === "waiting" ? <WaitingCount account={account} /> : <ListCount account={account} list={list} />}
      </span>
    </button>
  )
}
export function PeopleNavigation(props: Props) {
  return (
    <nav
      aria-label="People lists"
      className="min-w-0 lg:pb-3"
    >
      <div className="lg:hidden">
        <ChoiceSelect
          label="People list"
          value={props.searching ? undefined : props.selected}
          choices={TABS}
          onChange={props.onSelect}
          placeholder="Search results"
        />
      </div>
      <div className="hidden space-y-5 lg:block">
        {GROUPS.map(([group, items]) => (
          <section key={group}>
            <h2 className="mb-1 px-3 text-[13px] font-semibold text-fg-muted">{group}</h2>
            {items.map((list) => <Item key={list} list={list} {...props} />)}
          </section>
        ))}
      </div>
    </nav>
  )
}
