import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import type { ListedPerson } from "@envoyos/tide-domain/people/Person"
import type { SmartList } from "@envoyos/tide-domain/people/SmartLists"
import type { XUser } from "@envoyos/tide-domain/x/XUser"
import { Empty } from "@envoyos/tide-ui/empty"
import { InputClear, InputGroup, InputGroupInput, InputIcon } from "@envoyos/tide-ui/input"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { PersonCard } from "@envoyos/tide-ui/tide/people/person-card"
import { Link } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { ArrowRightIcon, SearchIcon, UsersIcon } from "lucide-react"
import { type ChangeEvent, useCallback, useEffect, useMemo, useState } from "react"
import { scopedAccountsAtom } from "../../../atoms/accounts.ts"
import { AccountPicker } from "../../../components/AccountPicker.tsx"
import { Page } from "../../../components/layout/Page.tsx"
import { ListFooter } from "../../../components/ListFooter.tsx"
import { WindowList } from "../../../components/WindowList.tsx"
import { useAccountRef } from "../../../hooks/useAccountRef.ts"
import { useNow } from "../../../hooks/useNow.ts"
import { usePaged } from "../../../hooks/usePaged.ts"
import { SAMPLE_PERSON } from "../../../lib/samples.ts"
import { listFirstPageAtom, listPages, listQuery, searchPages } from "../atoms/people.ts"
import { PeopleNavigation } from "../components/PeopleNavigation.tsx"
import { FoundPersonRow, ListedPersonRow } from "../components/PersonRow.tsx"
import { ReplyQueue } from "../components/ReplyQueue.tsx"
import { type PeopleSearch, type PeopleTab, REASONS, TABS, withSearch } from "../model/lists.ts"

const GROUP = <UsersIcon />
const GLASS = <SearchIcon />
const SEARCH_ICON = <SearchIcon />
const TYPING_MS = 300
const SAMPLE_CARD = <PersonCard person={SAMPLE_PERSON} />
const LOADING = (
  <Skeleton loading label="Loading people">
    <div className="flex flex-col gap-3">
      {SAMPLE_CARD}
      {SAMPLE_CARD}
      {SAMPLE_CARD}
    </div>
  </Skeleton>
)
const MORE = <Skeleton loading label="Loading more people">{SAMPLE_CARD}</Skeleton>

const listedKey = (listed: ListedPerson) => listed.profile.id
const foundKey = (person: XUser) => person.id

function ListView(
  { account, list, search }: { readonly search: PeopleSearch; readonly account: Account; readonly list: SmartList }
) {
  const people = usePaged(listPages.pages, listPages.page, listQuery(account.id, list))
  const ref = useAccountRef(account)
  const now = useNow(60_000)
  const render = useCallback(
    (listed: ListedPerson) => <ListedPersonRow search={search} listed={listed} account={ref} now={now} />,
    [now, ref, search]
  )
  if (people.failed) return <LoadProblem onRetry={people.retry}>Couldn't load this list.</LoadProblem>
  if (people.items === undefined) return LOADING
  if (people.items.length === 0) {
    return (
      <Empty
        icon={GROUP}
        title="No one here yet"
        description="This list updates as the extension sees activity on X."
      />
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <WindowList gap={0} items={people.items} keyOf={listedKey} estimate={150} render={render} label="People" />
      <ListFooter list={people} loading={MORE} problem="Couldn't load more people." />
    </div>
  )
}

function Reconnect({ account, search }: { readonly account: Account; readonly search: PeopleSearch }) {
  const page = useAtomValue(listFirstPageAtom(account.id, "goingCold"))
  const ref = useAccountRef(account)
  const now = useNow(60000)
  const target = useMemo(() => withSearch(search, { list: "goingCold" }), [search])
  if (!AsyncResult.isSuccess(page) || !page.value.items.length) return null
  return (
    <section className="border-t border-divider">
      <header className="flex items-center justify-between gap-3 px-4 pt-5">
        <h2 className="text-[17px] font-bold">Reconnect</h2>
        <Link
          className="flex items-center gap-1 text-sm text-accent focus-ring hover:underline"
          to="/people"
          search={target}
        >
          View all <ArrowRightIcon className="size-4" aria-hidden="true" />
        </Link>
      </header>
      <p className="px-4 pt-1 text-sm text-fg-muted">You used to interact, but it’s been at least three weeks.</p>
      {page.value.items.slice(0, 3).map((person) => (
        <ListedPersonRow key={person.profile.id} listed={person} account={ref} now={now} search={search} />
      ))}
    </section>
  )
}
function SearchView({ words, search }: { readonly words: string; readonly search: PeopleSearch }) {
  const renderFound = useCallback((person: XUser) => <FoundPersonRow person={person} search={search} />, [search])
  const found = usePaged(searchPages.pages, searchPages.page, words)
  if (found.failed) return <LoadProblem onRetry={found.retry}>Couldn't search people.</LoadProblem>
  if (found.items === undefined) return LOADING
  if (found.items.length === 0) return <Empty icon={GLASS} title={`No one matches “${words}”`} />
  return (
    <div className="flex flex-col gap-3">
      <WindowList
        gap={0}
        items={found.items}
        keyOf={foundKey}
        estimate={130}
        render={renderFound}
        label="People found"
      />
      <ListFooter list={found} loading={MORE} problem="Couldn't load more people." />
    </div>
  )
}

function SearchField({ words, onWords }: { readonly words: string; readonly onWords: (q: string) => void }) {
  const [draft, setDraft] = useState(words)
  // The URL changed elsewhere (Back, a link): the field follows.
  const [seen, setSeen] = useState(words)
  if (seen !== words) {
    setSeen(words)
    setDraft(words)
  }
  useEffect(() => {
    if (draft.trim() === words) return
    const timer = setTimeout(() => onWords(draft), TYPING_MS)
    return () => clearTimeout(timer)
  }, [draft, words, onWords])
  const type = useCallback((event: ChangeEvent<HTMLInputElement>) => setDraft(event.currentTarget.value), [])
  const clear = useCallback(() => {
    setDraft("")
    onWords("")
  }, [onWords])
  return (
    <InputGroup size="md" className="rounded-full bg-bg shadow-hairline dark:bg-bg-2 dark:shadow-none">
      <InputIcon>{SEARCH_ICON}</InputIcon>
      <InputGroupInput
        type="search"
        value={draft}
        onChange={type}
        maxLength={100}
        placeholder="Search names, handles or bios"
        aria-label="Search people"
        enterKeyHint="search"
      />
      {draft === "" ? null : <InputClear onClick={clear} />}
    </InputGroup>
  )
}

function PeopleBody({
  accounts,
  search,
  onSearch
}: {
  readonly accounts: ReadonlyArray<Account>
  readonly search: PeopleSearch
  readonly onSearch: (search: PeopleSearch) => void
}) {
  const account = accounts.find((each) => each.id === search.account) ?? accounts[0]!
  const list: PeopleTab = search.list ?? "waiting"
  const change = useCallback(
    (next: Parameters<typeof withSearch>[1]) => onSearch(withSearch(search, next)),
    [onSearch, search]
  )
  const pickAccount = useCallback((next: AccountId) => change({ account: next }), [change])
  const pickList = useCallback((next: PeopleTab) => change({ list: next, q: undefined }), [change])
  const setOrder = useCallback((order: PeopleSearch["order"]) => change({ order }), [change])
  const setWords = useCallback((q: string) => change({ q }), [change])
  const context = useMemo(() => withSearch(search, { account: account.id }), [account.id, search])
  const searching = Boolean(search.q)
  return (
    <div className="mx-auto grid w-full max-w-[1080px] flex-1 grid-cols-[minmax(0,1fr)] content-start border-divider pb-24 md:border-x md:pb-12">
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-divider px-4 py-3">
        <h1 className="text-xl font-bold tracking-tight">People</h1>
        <AccountPicker
          accounts={accounts}
          picked={account.id}
          onPick={pickAccount}
          className="max-w-full flex-nowrap overflow-x-auto py-1 [scrollbar-width:none]"
        />
      </header>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-start lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid min-w-0 gap-3 p-4 max-lg:pb-0 lg:sticky lg:top-0 lg:col-start-2 lg:row-start-1 lg:max-h-dvh lg:overflow-y-auto">
          <SearchField words={search.q ?? ""} onWords={setWords} />
          <PeopleNavigation account={account.id} selected={list} onSelect={pickList} searching={searching} />
        </div>
        <div className="min-w-0 self-stretch border-divider lg:col-start-1 lg:row-start-1 lg:border-e">
          <header className="grid gap-1 border-b border-divider px-4 py-4">
            <h2 className="text-[17px] font-bold max-lg:sr-only">
              {searching ? "Search results" : TABS.find(([key]) => key === list)?.[1]}
            </h2>
            <p className="text-sm text-fg-muted">
              {searching ? "Searching everyone across your accounts." : REASONS[list]}
            </p>
          </header>
          {search.q ? <SearchView words={search.q} search={context} /> : list === "waiting" ?
            (
              <>
                <ReplyQueue onOrder={setOrder} key={account.id} account={account} search={context} />
                <Reconnect account={account} search={context} />
              </>
            ) :
            <ListView account={account} list={list} search={context} />}
        </div>
      </div>
    </div>
  )
}

export function PeopleScreen({
  search,
  onSearch
}: {
  readonly search: PeopleSearch
  readonly onSearch: (search: PeopleSearch) => void
}) {
  const accounts = useAtomValue(scopedAccountsAtom)
  const retry = useAtomRefresh(scopedAccountsAtom)

  if (AsyncResult.isFailure(accounts)) {
    return (
      <Page title="People">
        <LoadProblem onRetry={retry}>Couldn't load your accounts.</LoadProblem>
      </Page>
    )
  }
  if (!AsyncResult.isSuccess(accounts)) {
    return (
      <Page title="People">
        {LOADING}
      </Page>
    )
  }
  if (accounts.value.length === 0) {
    return (
      <Page title="People">
        <Empty
          icon={GROUP}
          title="No X accounts yet"
          description="Open X with the tide extension to add an account."
        />
      </Page>
    )
  }
  return <PeopleBody accounts={accounts.value} search={search} onSearch={onSearch} />
}
