import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import type { Surface } from "@envoyos/tide-domain/x/Surface"
import { Button } from "@envoyos/tide-ui/button"
import { InputClear, InputGroup, InputGroupInput, InputIcon } from "@envoyos/tide-ui/input"
import { Toggle } from "@envoyos/tide-ui/toggle"
import { SearchIcon, SlidersHorizontalIcon } from "lucide-react"
import { type ChangeEvent, useCallback, useEffect, useMemo, useState } from "react"
import {
  DID,
  type Did,
  filtersOn,
  type LibrarySearch,
  LIKES,
  MEDIA,
  type Media,
  type MinLikes,
  SINCE,
  type Since,
  SURFACES
} from "../model/search.ts"
import { AuthorFilter } from "./AuthorFilter.tsx"
import { FilterSelect } from "./FilterSelect.tsx"

const QUICK =
  "h-8 shrink-0 rounded-full bg-field px-3 text-[13px] font-medium text-fg-muted data-pressed:bg-accent-100 data-pressed:text-accent-700 dark:data-pressed:text-accent"
const SEARCH_ICON = <SearchIcon />
// Typing settles before the URL (and the search) follows it.
const TYPING_MS = 300

/**
 * The library's search: the words (searched as the user pauses typing), then each filter as a pill, and a way to clear
 * them all. With one account scoped in the sidebar, the account filter steps aside.
 */
export function LibraryToolbar({
  search,
  accounts,
  scoped,
  empty,
  onChange
}: {
  readonly search: LibrarySearch
  readonly accounts: ReadonlyArray<Account>
  readonly scoped: boolean
  /** Nothing captured at all: the filters have nothing to narrow, so they wait. */
  readonly empty: boolean
  readonly onChange: (change: Partial<{ [K in keyof LibrarySearch]: LibrarySearch[K] | undefined }>) => void
}) {
  const [words, setWords] = useState(search.q ?? "")
  // The URL changed elsewhere (Back, a link): the field follows.
  const [seen, setSeen] = useState(search.q)
  if (seen !== search.q) {
    setSeen(search.q)
    setWords(search.q ?? "")
  }
  const [expanded, setExpanded] = useState(false)
  const toggle = useCallback(() => setExpanded((v) => !v), [])
  const count = filtersOn(search)
  useEffect(() => {
    if (words.trim() === (search.q ?? "")) return
    const timer = setTimeout(() => onChange({ q: words.trim() }), TYPING_MS)
    return () => clearTimeout(timer)
  }, [words, search.q, onChange])
  const type = useCallback((event: ChangeEvent<HTMLInputElement>) => setWords(event.currentTarget.value), [])
  const liked = useCallback(() => onChange({ did: search.did === "liked" ? undefined : "liked" }), [
    search.did,
    onChange
  ])
  const replies = useCallback(() => onChange({ did: search.did === "replied" ? undefined : "replied" }), [
    search.did,
    onChange
  ])
  const videos = useCallback(() => onChange({ media: search.media === "video" ? undefined : "video" }), [
    search.media,
    onChange
  ])
  const week = useCallback(() => onChange({ since: search.since === "week" ? undefined : "week" }), [
    search.since,
    onChange
  ])
  const clearWords = useCallback(() => {
    setWords("")
    onChange({ q: undefined })
  }, [onChange])

  const accountChoices = useMemo(
    () => accounts.map((account): readonly [AccountId, string] => [account.id, `@${account.handle}`]),
    [accounts]
  )
  const setAccount = useCallback((account: AccountId | undefined) => onChange({ account }), [onChange])
  const setAuthor = useCallback((author: string | undefined) => onChange({ author }), [onChange])
  const setSince = useCallback((since: Since | undefined) => onChange({ since }), [onChange])
  const setMedia = useCallback((media: Media | undefined) => onChange({ media }), [onChange])
  const setLikes = useCallback((likes: MinLikes | undefined) => onChange({ likes }), [onChange])
  const setDid = useCallback((did: Did | undefined) => onChange({ did }), [onChange])
  const setSurface = useCallback((surface: Surface | undefined) => onChange({ surface }), [onChange])
  const clearAll = useCallback(() => {
    onChange({
      account: undefined,
      author: undefined,
      since: undefined,
      media: undefined,
      likes: undefined,
      did: undefined,
      surface: undefined
    })
  }, [onChange])

  return (
    <div className="flex min-w-0 flex-col gap-3 border-b border-divider p-4">
      <div className="flex min-w-0 items-center gap-2">
        <InputGroup size="md" className="min-w-0 flex-1 rounded-full bg-field shadow-none">
          <InputIcon>{SEARCH_ICON}</InputIcon>
          <InputGroupInput
            type="search"
            value={words}
            onChange={type}
            maxLength={200}
            placeholder="Search posts"
            aria-label="Search posts"
            enterKeyHint="search"
          />
          {words === "" ? null : <InputClear onClick={clearWords} />}
        </InputGroup>
        <Button size="sm" variant="secondary" shape="pill" aria-expanded={expanded} onClick={toggle}>
          <SlidersHorizontalIcon aria-hidden="true" />Filters{count > 0 ? ` (${count})` : ""}
        </Button>
      </div>
      {!empty && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Toggle pressed={search.did === "liked"} onPressedChange={liked} className={QUICK}>Liked</Toggle>
          <Toggle pressed={search.did === "replied"} onPressedChange={replies} className={QUICK}>Replied to</Toggle>
          <Toggle pressed={search.media === "video"} onPressedChange={videos} className={QUICK}>Videos</Toggle>
          <Toggle pressed={search.since === "week"} onPressedChange={week} className={QUICK}>Past week</Toggle>
          {count > 0 && (
            <Button variant="ghost" size="xs" onClick={clearAll} className="ms-auto text-accent">Reset filters</Button>
          )}
        </div>
      )}
      {!expanded ?
        null :
        (
          <div
            role="toolbar"
            aria-label="Filters"
            className="flex flex-wrap items-center gap-2 border-t border-divider pt-3"
          >
            {scoped || accounts.length < 2 ? null : (
              <FilterSelect
                label="Seen by"
                value={search.account}
                choices={accountChoices}
                anyLabel="Any account"
                onChange={setAccount}
              />
            )}
            <AuthorFilter author={search.author} onChange={setAuthor} />
            <FilterSelect label="Posted" value={search.since} choices={SINCE} anyLabel="Any time" onChange={setSince} />
            <FilterSelect label="You" value={search.did} choices={DID} anyLabel="Anything" onChange={setDid} />
            <FilterSelect
              label="Media"
              value={search.media}
              choices={MEDIA}
              anyLabel="With or without"
              onChange={setMedia}
            />
            <FilterSelect label="Likes" value={search.likes} choices={LIKES} anyLabel="Any" onChange={setLikes} />
            <FilterSelect
              label="Where"
              value={search.surface}
              choices={SURFACES}
              anyLabel="Anywhere"
              onChange={setSurface}
            />
          </div>
        )}
    </div>
  )
}
