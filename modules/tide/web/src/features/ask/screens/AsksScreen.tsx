import { useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import type { Conversation, Subject } from "@envoyos/tide-domain/ask/Conversation"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@envoyos/tide-ui/alert-dialog"
import { Button } from "@envoyos/tide-ui/button"
import { Empty } from "@envoyos/tide-ui/empty"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/tide-ui/segmented-control"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { AccountAvatar, type AccountRef } from "@envoyos/tide-ui/tide/account-avatar"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { toast } from "@envoyos/tide-ui/toast"
import { Link } from "@tanstack/react-router"
import { format, isSameDay, subDays } from "date-fns"
import * as DateTime from "effect/DateTime"
import * as Exit from "effect/Exit"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { MessagesSquareIcon, SearchIcon, SquarePenIcon, Trash2Icon } from "lucide-react"
import { type ChangeEvent, useCallback, useMemo, useState } from "react"
import { accountsAtom } from "../../../atoms/accounts.ts"
import { askSheetAtom } from "../../../atoms/askSheet.ts"
import { AppMark } from "../../../components/Brand.tsx"
import { ListFooter } from "../../../components/ListFooter.tsx"
import { useAccountRefs } from "../../../hooks/useAccountRef.ts"
import { useNow } from "../../../hooks/useNow.ts"
import { usePaged } from "../../../hooks/usePaged.ts"
import { appName } from "../../../lib/identity.ts"
import { askReactivityKey, conversationsAtom, deleteAtom } from "../atoms/ask.ts"

const ICON = <MessagesSquareIcon />
const TRASH = <Trash2Icon />
const SAMPLE_ROW = (
  <div className="flex h-[72px] items-center gap-3 px-3">
    <span className="size-9 rounded-full">T</span>
    <div className="flex flex-1 flex-col gap-1">
      <span className="h-5 w-3/5">A conversation's title</span>
      <span className="h-[18px] w-1/3">Account and post</span>
    </div>
    <span className="w-14">2:30 PM</span>
  </div>
)
const SAMPLE = (
  <div>
    <h2 className="h-8 px-3">Today</h2>
    {SAMPLE_ROW}
    {SAMPLE_ROW}
    {SAMPLE_ROW}
  </div>
)
const MORE = <Skeleton loading label="Loading more asks">{SAMPLE_ROW}</Skeleton>

const subjectWords = (subject: Subject | null): string => {
  if (subject === null) return "Conversation"
  switch (subject._tag) {
    case "Post":
      return "Post"
    case "Link":
      return "Link"
    case "Screenshot":
      return "Screenshot"
    case "Text":
      return "Pasted text"
  }
}

function Row(
  { conversation, account }: { readonly conversation: Conversation; readonly account: AccountRef | undefined }
) {
  const params = useMemo(() => ({ conversationId: conversation.id }), [conversation.id])
  const remove = useAtomSet(deleteAtom(conversation.id), { mode: "promiseExit" })
  const [confirming, setConfirming] = useState(false)
  const ask = useCallback(() => setConfirming(true), [])
  const confirm = useCallback(async () => {
    const exit = await remove({ params: { id: conversation.id }, reactivityKeys: [askReactivityKey] })
    if (Exit.isSuccess(exit)) toast.success({ title: "Conversation deleted" })
    else toast.error({ title: "That conversation wasn't deleted", description: "Try again in a moment." })
  }, [conversation.id, remove])
  const title = conversation.title || "Untitled conversation"
  const updated = DateTime.toDate(conversation.updatedAt)
  return (
    <li className="group flex min-w-0 items-center rounded-2xl pe-2 hover:bg-hover focus-within:bg-hover">
      <Link
        to="/asks/$conversationId"
        params={params}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl py-3.5 ps-2 pe-1 text-start outline-none focus-ring sm:ps-3"
      >
        {account ?
          <AccountAvatar account={account} size="md" /> :
          (
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-field">
              <AppMark size={22} />
            </span>
          )}
        <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1">
          <span className="col-span-2 line-clamp-2 sm:col-span-1 text-[15px] leading-5 font-semibold text-fg [overflow-wrap:anywhere]">
            {title}
          </span>
          <span className="row-start-2 flex items-center gap-2 truncate text-[13px] leading-5 text-fg-muted">
            {account && <span className="truncate">@{account.handle}</span>}
            <span>{subjectWords(conversation.subject)}</span>
            {conversation.surface !== "web" && (
              <span className="capitalize">{conversation.surface === "extension" ? "X" : conversation.surface}</span>
            )}
          </span>
          <time
            dateTime={updated.toISOString()}
            title={format(updated, "PPpp")}
            className="col-start-2 row-start-2 sm:row-start-1 self-start text-[13px] leading-5 text-fg-muted tabular"
          >
            {format(updated, "h:mm a")}
          </time>
        </span>
      </Link>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Delete “${title}”`}
        onClick={ask}
        className="text-fg-muted hover:text-danger-fg pointer-fine:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
      >
        <Trash2Icon aria-hidden="true" />
      </Button>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader icon={TRASH}>
            <AlertDialogTitle>Delete “{title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              You’ll keep any suggestions you saved from this conversation.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={confirm}>Delete conversation</AlertDialogAction>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  )
}

/** Past conversations with Ask tide, newest first, each with its title, what it was about and when; one opens the sheet. */
export function AsksScreen() {
  const [source, setSource] = useState("outsideX")
  const list = usePaged(conversationsAtom.pages, conversationsAtom.page, source)
  const opening = useAtomSet(askSheetAtom)
  const now = new Date(useNow(60_000))
  const start = useCallback(() => opening({ _tag: "New" }), [opening])
  const accounts = useAtomValue(accountsAtom)
  const refs = useAccountRefs(AsyncResult.isSuccess(accounts) ? accounts.value : [])
  const [search, setSearch] = useState("")
  const change = useCallback((event: ChangeEvent<HTMLInputElement>) => setSearch(event.currentTarget.value), [])
  const query = search.trim().toLowerCase()
  const groups = new Map<string, Array<Conversation>>()
  const yesterday = subDays(now, 1)
  for (const item of list.items ?? []) {
    const account = item.accountId && refs.get(item.accountId)
    if (
      query && ![item.title || "Untitled conversation", account && `@${account.handle}`, subjectWords(item.subject)]
        .some((value) => value?.toLowerCase().includes(query))
    ) continue
    const date = DateTime.toDate(item.updatedAt)
    const label = isSameDay(date, now) ? "Today" : isSameDay(date, yesterday) ?
      "Yesterday" :
      format(date, date.getFullYear() === now.getFullYear() ? "MMMM d" : "MMMM d, yyyy")
    const group = groups.get(label)
    if (group) group.push(item)
    else groups.set(label, [item])
  }

  return (
    <div className="mx-auto flex w-full max-w-[800px] flex-col gap-5 px-4 pt-5 pb-28 sm:px-8 sm:pt-8">
      <header className="flex items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-[23px] font-bold tracking-tight">
          <AppMark size={28} className="text-accent" />Ask {appName}
        </h1>
        <Button shape="pill" onClick={start}>
          <SquarePenIcon aria-hidden="true" />New ask
        </Button>
      </header>
      <SegmentedControl
        aria-label="Conversation source"
        value={source}
        onValueChange={(value) => {
          if (value) setSource(value)
        }}
        className="self-start"
      >
        <SegmentedControlItem value="outsideX">{appName} &amp; Telegram</SegmentedControlItem>
        <SegmentedControlItem value="extension">From X</SegmentedControlItem>
        <SegmentedControlItem value="all">All</SegmentedControlItem>
      </SegmentedControl>
      <label className="flex h-11 items-center gap-2.5 rounded-full bg-field px-4 text-fg-muted focus-within:ring-1 focus-within:ring-accent">
        <SearchIcon aria-hidden="true" className="size-[18px] shrink-0" />
        <input
          type="search"
          aria-label="Search conversations"
          placeholder="Search by title or account"
          value={search}
          onChange={change}
          className="min-w-0 flex-1 bg-transparent text-[15px] text-fg outline-none placeholder:text-fg-muted"
        />
      </label>
      {list.failed ?
        <LoadProblem onRetry={list.retry}>Couldn't load your asks.</LoadProblem> :
        list.items === undefined ?
        <Skeleton loading label="Loading your asks">{SAMPLE}</Skeleton> :
        list.items.length === 0 ?
        (
          <Empty
            icon={ICON}
            title="No conversations yet"
            description="Start a new ask or ask about a post from your feed."
          />
        ) :
        (
          <div className="-mx-2 flex flex-col gap-5 sm:-mx-3">
            {groups.size === 0 && list.more === "done" && (
              <Empty icon={ICON} title="No matching conversations" description="Try a different title or account." />
            )}
            {Array.from(groups, ([label, items]) => (
              <section key={label}>
                <h2 className="px-2 py-1.5 text-[14px] leading-5 font-semibold text-fg-muted sm:px-3">{label}</h2>
                <ul>
                  {items.map((conversation) => (
                    <Row
                      key={conversation.id}
                      conversation={conversation}
                      account={conversation.accountId === null ? undefined : refs.get(conversation.accountId)}
                    />
                  ))}
                </ul>
              </section>
            ))}
            <ListFooter list={list} loading={MORE} problem="Couldn't load more asks." />
          </div>
        )}
    </div>
  )
}
