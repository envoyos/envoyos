/**
 * The command palette: search across apps, open a result in its app or another one, open an app or one of its
 * shortcuts, capture text, and run what apps provide to Home. It loads on first use, then stays mounted so a run's
 * toast outlives the dialog.
 * @stability unstable
 * @since 0.0.1
 */
import "../palette.css"
import type { HomeOperation } from "@envoyos/api/Operations"
import { AppIdentities, AppMark } from "@envoyos/react-host/AppLabel"
import { usePreference } from "@envoyos/react-host/Preferences"
import { useAtomRefresh, useAtomSet, useAtomValue } from "@envoyos/react/Runtime"
import { acceptedParts, openUrl } from "@envoyos/sdk/Intents"
import { format } from "@envoyos/sdk/Resource"
import { Button } from "@envoyos/ui/button"
import {
  Command,
  CommandEmpty,
  CommandFooter,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList
} from "@envoyos/ui/command"
import { Dialog, DialogContent, DialogTitle } from "@envoyos/ui/dialog"
import { ActivityIcon, ArrowUpRight, PencilIcon, PlayIcon } from "@envoyos/ui/icons"
import { toast, Toaster } from "@envoyos/ui/toast"
import { Exit, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { use, useEffect, useRef, useState } from "react"

import { captureAtom } from "../../capture/atoms/capture.ts"
import { CapturePrompt } from "../../capture/components/CapturePrompt.tsx"
import { captureKey, defaultHandler } from "../../capture/model/handlers.ts"
import { safeLink } from "../../home/model/desktop.ts"
import { handlersAtom } from "../../intents/atoms/intents.ts"
import { operationsAtom, runOperationAtom, searchAtom } from "../atoms/palette.ts"
import { type Destination, matches, operationValue, outcome, resultPrefix, withPrefix } from "../model/commands.ts"
import { OperationPrompt } from "./OperationPrompt.tsx"

/**
 * One search result, as Core answers it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SearchResult {
  readonly app: string
  readonly kind: string
  readonly id: string
  readonly title: string
  readonly link: string
}

/**
 * Props for `Palette`. `destinations` are the apps and the shortcuts and commands apps declare. `activity` is the
 * address of the timeline.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export interface PaletteProps {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly destinations: ReadonlyArray<Destination>
  readonly activity: string
}

// Core matches each query, so a shorter one only lists noise.
const shortest = 2

// Waits for a pause in typing, so each word sends one search.
function useSettled(query: string) {
  const [settled, settle] = useState("")

  useEffect(() => {
    const timer = setTimeout(() => settle(query.trim()), 150)

    return () => clearTimeout(timer)
  }, [query])

  return settled.length >= shortest && query.trim().length >= shortest ? settled : ""
}

/**
 * The palette dialog and the toasts its runs show.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Palette({ open, onOpenChange, destinations, activity }: PaletteProps) {
  const [query, setQuery] = useState("")
  const [prompting, setPrompting] = useState<HomeOperation>()
  const [capturing, setCapturing] = useState(false)
  const term = useSettled(query)
  const found = useAtomValue(searchAtom(term))
  const retrySearch = useAtomRefresh(searchAtom(term))
  const answered = Option.getOrUndefined(AsyncResult.value(found))?.items
  // The previous answer stays listed until the next term's answer lands, so the list does not empty between words.
  const [lastResults, keepResults] = useState<ReadonlyArray<SearchResult>>([])
  const typed = query.trim().length >= shortest
  const settled = typed && term === query.trim()
  const searching = typed && (!settled || AsyncResult.isInitial(found) || found.waiting)
  const failed = settled && AsyncResult.isFailure(found) && !found.waiting
  const results: ReadonlyArray<SearchResult> = !typed ? [] : answered && !found.waiting ? answered : lastResults
  const listed = useAtomValue(operationsAtom)
  const operations = Option.getOrUndefined(AsyncResult.value(listed)) ?? []
  const execute = useAtomSet(runOperationAtom, { mode: "promiseExit" })
  const send = useAtomSet(captureAtom, { mode: "promiseExit" })
  const identities = use(AppIdentities)
  const handlers = Option.getOrUndefined(AsyncResult.value(useAtomValue(handlersAtom))) ?? []
  const refreshOperations = useAtomRefresh(operationsAtom)
  const refreshHandlers = useAtomRefresh(handlersAtom)
  const opened = useRef(open)

  useEffect(() => {
    if (answered && !found.waiting) keepResults(answered)
  }, [answered, found.waiting])

  // The palette stays mounted after its first open, so it reads what apps offer again each time it opens: an app
  // installed or removed meanwhile shows at once.
  useEffect(() => {
    if (open && !opened.current) {
      refreshOperations()
      refreshHandlers()
    }

    opened.current = open
  }, [open, refreshHandlers, refreshOperations])
  const [chosen] = usePreference(captureKey, "")
  const capture = defaultHandler(handlers, chosen)
  // Another app's open or edit handler that takes a result's kind opens it there.
  const openWith = results.flatMap((result) => {
    const reference = format(result)

    return handlers.flatMap(({ app, origin, handler }) =>
      app !== result.app && handler.path && acceptedParts(handler, { reference }).length > 0
        ? [{ result, label: handler.title, app, href: openUrl(origin, handler.path, reference) }]
        : []
    )
  })

  function close() {
    onOpenChange(false)
    setQuery("")
    setPrompting(undefined)
    setCapturing(false)
  }

  // The prompt stays open until the capture lands, so a failure keeps the text and a retry reuses its key.
  function captured(text: string, key: string) {
    if (!capture) return Promise.resolve(false)

    const payload = { installation: capture.installation, handler: capture.handler.id, key, text }

    return send({ payload }).then((exit) => {
      if (Exit.isFailure(exit)) return false

      close()
      toast.success("Sent to " + capture.name + ".", { description: capture.handler.title })

      return true
    })
  }

  function start(operation: HomeOperation, input: Readonly<Record<string, string>> = {}) {
    close()

    const { app, name, version } = operation
    void execute({ payload: { app, name, version, key: crypto.randomUUID(), input } }).then((exit) => {
      if (Exit.isFailure(exit)) {
        toast.error("Couldn’t run " + operation.title + ". Try again.", { description: operation.appName })
        return
      }

      const { tone, message } = outcome(operation, exit.value.status)
      const show = tone === "success" ? toast.success : tone === "error" ? toast.error : toast

      show(message, { description: operation.appName })
    })
  }

  function act(value: string) {
    if (value.startsWith(resultPrefix)) {
      const link = safeLink(results[Number(value.slice(resultPrefix.length))]?.link ?? "")
      if (link) location.assign(link)
      return
    }
    if (value.startsWith(withPrefix)) {
      const target = openWith[Number(value.slice(withPrefix.length))]
      if (target) location.assign(target.href)
      return
    }
    if (value === "activity") return location.assign(activity)
    if (value === "capture") return setCapturing(true)

    const destination = destinations.find((entry) => "open:" + entry.href === value)
    if (destination) return location.assign(destination.href)

    const operation = operations.find((entry) => operationValue(entry) === value)
    if (operation?.field) setPrompting(operation)
    else if (operation) start(operation)
  }

  return (
    <div data-shell="">
      <Toaster />
      <Dialog
        open={open}
        presentation="dialog"
        onOpenChange={(next) => {
          if (next) onOpenChange(true)
          else close()
        }}
      >
        <DialogContent
          data-shell=""
          showClose={false}
          morph={false}
          className="popup-surface mt-[13dvh] mb-auto w-[min(720px,calc(100%-2rem))] bg-popover"
        >
          <DialogTitle className="sr-only">
            {prompting ? prompting.title : capturing ? "Quick capture" : "Search Home"}
          </DialogTitle>
          {capturing && capture ?
            (
              <CapturePrompt
                app={capture.name}
                title={capture.handler.title}
                onBack={() => setCapturing(false)}
                onSend={captured}
              />
            ) :
            prompting ?
            (
              <OperationPrompt
                operation={prompting}
                onBack={() => setPrompting(undefined)}
                onRun={(input) => start(prompting, input)}
              />
            ) :
            (
              <Command onAction={act} query={query} onQueryChange={setQuery} filter={matches} autoHighlight loop>
                <CommandInput
                  aria-label="Search apps, records and actions"
                  placeholder="Search or run an action…"
                />
                {!searching && !failed && <CommandEmpty>Nothing matches “{query.trim()}”.</CommandEmpty>}
                <CommandList>
                  {searching && results.length === 0 && (
                    <p role="status" className="px-3 py-2 text-xs text-fg-muted">Searching your apps…</p>
                  )}
                  {failed && (
                    <div role="alert" className="flex items-center gap-3 px-3 py-2 text-xs text-fg-muted">
                      Couldn’t search your apps. Check the connection and try again.
                      <Button size="sm" variant="ghost" onClick={retrySearch}>Retry</Button>
                    </div>
                  )}
                  {results.length > 0 && (
                    <CommandGroup>
                      <CommandGroupLabel>Results</CommandGroupLabel>
                      {results.map((result, index) => (
                        <CommandItem
                          key={result.app + "/" + result.kind + "/" + result.id}
                          value={resultPrefix + index}
                          label={result.title}
                          keywords={[identities.get(result.app)?.name ?? result.app]}
                          icon={<AppMark app={result.app} />}
                        >
                          <span className="min-w-0 truncate">{result.title}</span>
                          <span className="ms-auto shrink-0 ps-3 text-xs text-fg-subtle">
                            {identities.get(result.app)?.name ?? result.app}
                          </span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  )}
                  {openWith.length > 0 && (
                    <CommandGroup>
                      <CommandGroupLabel>Open with</CommandGroupLabel>
                      {openWith.map(({ app, result, label, href }, index) => (
                        <CommandItem
                          key={href}
                          value={withPrefix + index}
                          label={label}
                          keywords={[result.title]}
                          icon={<AppMark app={app} />}
                        >
                          <span className="min-w-0 truncate">{label}</span>
                          <span className="ms-auto min-w-0 shrink truncate ps-3 text-xs text-fg-subtle">
                            {result.title}
                          </span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  )}
                  {destinations.length > 0 && (
                    <CommandGroup>
                      <CommandGroupLabel>Apps and shortcuts</CommandGroupLabel>
                      {destinations.map((entry) => (
                        <CommandItem
                          key={entry.href}
                          value={"open:" + entry.href}
                          label={entry.name}
                          keywords={entry.section ? [entry.section] : []}
                          icon={entry.id ? <AppMark app={entry.id} /> : <ArrowUpRight aria-hidden="true" />}
                        >
                          <span className="min-w-0 truncate">{entry.name}</span>
                          {entry.section && (
                            <span className="ms-auto shrink-0 ps-3 text-xs text-fg-subtle">{entry.section}</span>
                          )}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  )}
                  <CommandGroup>
                    <CommandGroupLabel>Actions</CommandGroupLabel>
                    {operations.map((operation) => (
                      <CommandItem
                        key={operationValue(operation)}
                        value={operationValue(operation)}
                        label={operation.title}
                        keywords={[operation.appName, operation.description]}
                        icon={<PlayIcon aria-hidden="true" />}
                      >
                        <span className="min-w-0 truncate">
                          {operation.field ? operation.title + "…" : operation.title}
                        </span>
                        <span className="ms-auto shrink-0 ps-3 text-xs text-fg-subtle">{operation.appName}</span>
                      </CommandItem>
                    ))}
                    {capture && (
                      <CommandItem
                        value="capture"
                        label="Quick capture"
                        keywords={["note", "capture", "inbox", capture.name]}
                        icon={<PencilIcon aria-hidden="true" />}
                      >
                        <span className="min-w-0 truncate">Quick capture…</span>
                        <span className="ms-auto shrink-0 ps-3 text-xs text-fg-subtle">{capture.name}</span>
                      </CommandItem>
                    )}
                    <CommandItem
                      value="activity"
                      label="Show activity"
                      keywords={["timeline", "events", "history"]}
                      icon={<ActivityIcon aria-hidden="true" />}
                    >
                      Show activity
                    </CommandItem>
                  </CommandGroup>
                </CommandList>
                <CommandFooter />
              </Command>
            )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
