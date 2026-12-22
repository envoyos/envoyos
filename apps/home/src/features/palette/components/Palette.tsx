/**
 * The command palette: search across apps, open an app or one of its shortcuts, and run what apps provide to Home.
 * It loads on first use, then stays mounted so a run's toast outlives the dialog.
 * @stability unstable
 * @since 0.0.1
 */
import "../palette.css"
import type { HomeOperation } from "@envoyos/api/Operations"
import { AppIdentities } from "@envoyos/react-host/AppLabel"
import { useAtomSet, useAtomValue } from "@envoyos/react/Runtime"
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
import { ActivityIcon, ArrowUpRight, PlayIcon } from "@envoyos/ui/icons"
import { toast, Toaster } from "@envoyos/ui/toast"
import { Exit, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { use, useEffect, useState } from "react"

import { operationsAtom, runOperationAtom, searchAtom } from "../atoms/palette.ts"
import { type Destination, matches, operationValue, outcome, resultPrefix } from "../model/commands.ts"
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
 * Another app that can open a search result. The palette lists these under its results.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface OpenWith {
  readonly label: string
  readonly run: () => void
}

/**
 * Props for `Palette`. `destinations` are the apps and the shortcuts and commands apps declare. `activity` is the
 * address of the timeline. `openWith` names the other apps that open a search result; 18.14's intent handlers supply
 * it, and without it a result opens only in its own app.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export interface PaletteProps {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly destinations: ReadonlyArray<Destination>
  readonly activity: string
  readonly openWith?: ((result: SearchResult) => ReadonlyArray<OpenWith>) | undefined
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
export function Palette({ open, onOpenChange, destinations, activity, openWith }: PaletteProps) {
  const [query, setQuery] = useState("")
  const [prompting, setPrompting] = useState<HomeOperation>()
  const term = useSettled(query)
  const found = useAtomValue(searchAtom(term))
  const results: ReadonlyArray<SearchResult> = term ? Option.getOrUndefined(AsyncResult.value(found))?.items ?? [] : []
  const listed = useAtomValue(operationsAtom)
  const operations = Option.getOrUndefined(AsyncResult.value(listed)) ?? []
  const execute = useAtomSet(runOperationAtom, { mode: "promiseExit" })
  const identities = use(AppIdentities)
  const handlers = results.flatMap((result) => (openWith?.(result) ?? []).map((handler) => ({ result, handler })))

  function close() {
    onOpenChange(false)
    setQuery("")
    setPrompting(undefined)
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
      const result = results[Number(value.slice(resultPrefix.length))]
      if (result) location.assign(result.link)
      return
    }
    if (value === "activity") return location.assign(activity)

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
          <DialogTitle className="sr-only">{prompting ? prompting.title : "Search Home"}</DialogTitle>
          {prompting ?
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
                  placeholder="Search apps, records and actions…"
                />
                <CommandEmpty>Nothing matches “{query.trim()}”.</CommandEmpty>
                <CommandList>
                  {results.length > 0 && (
                    <CommandGroup>
                      <CommandGroupLabel>Results</CommandGroupLabel>
                      {results.map((result, index) => (
                        <CommandItem
                          key={result.app + "/" + result.kind + "/" + result.id}
                          value={resultPrefix + index}
                          label={result.title}
                          keywords={[identities.get(result.app)?.name ?? result.app]}
                        >
                          <span className="min-w-0 truncate">{result.title}</span>
                          <span className="ms-auto shrink-0 ps-3 text-xs text-fg-subtle">
                            {identities.get(result.app)?.name ?? result.app}
                          </span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  )}
                  {handlers.length > 0 && (
                    <CommandGroup>
                      <CommandGroupLabel>Open with</CommandGroupLabel>
                      {handlers.map(({ result, handler }) => (
                        <CommandItem
                          key={result.app + "/" + result.id + "/" + handler.label}
                          value={"with:" + result.app + "/" + result.id + "/" + handler.label}
                          label={handler.label}
                          onSelect={handler.run}
                        >
                          {handler.label}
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
                          icon={<ArrowUpRight aria-hidden="true" />}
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
