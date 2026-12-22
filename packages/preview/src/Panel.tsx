/**
 * The preview panel: a pill in the corner naming the scenario and the number of changes on top of it, and a drawer,
 * also opened with Cmd+. or Ctrl+., with a tab per section. Each app passes its sections in review order, its own
 * beside the kit's. The panel keeps its own registry, so it never takes part in the app's state; it changes the app
 * only through the store, which the app sees through its API and live stream.
 *
 * ```tsx
 * <Panel
 *   preview={preview}
 *   sections={[
 *     { id: "scenario", label: "Scenario", Component: ScenarioSection },
 *     { id: "pages", label: "Go to", Component: () => <Pages pages={pages} navigate={navigate} /> },
 *     { id: "runs", label: "Runs", Component: RunsSection },
 *     { id: "network", label: "Network", Component: NetworkSection }
 *   ]}
 * />
 * ```
 * @stability unstable
 * @since 0.0.1
 */
import { RegistryProvider, useAtomValue } from "@effect/atom-react"
import { Button } from "@envoyos/ui/button"
import { IconButton } from "@envoyos/ui/icon-button"
import { SlidersHorizontalIcon, XIcon } from "@envoyos/ui/icons"
import { Kbd } from "@envoyos/ui/kbd"
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from "@envoyos/ui/sheet"
import { type ComponentType, useEffect, useState } from "react"

import { type Preview, previewAtom, stateAtom } from "./PanelAtoms.ts"

/**
 * One tab of the drawer.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Section {
  readonly id: string
  readonly label: string
  readonly Component: ComponentType
}

/**
 * Render the panel beside the app. `preview` comes from `PanelAtoms.connect`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Panel({ preview, sections }: { readonly preview: Preview; readonly sections: ReadonlyArray<Section> }) {
  return (
    <RegistryProvider initialValues={[[previewAtom, preview]]}>
      <Drawer sections={sections} />
    </RegistryProvider>
  )
}

function Drawer({ sections }: { readonly sections: ReadonlyArray<Section> }) {
  const preview = useAtomValue(previewAtom)!
  const { log } = useAtomValue(stateAtom)
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState(sections[0]?.id)
  const Current = (sections.find((section) => section.id === tab) ?? sections[0])?.Component
  const { scenario, scenarios } = preview.activation

  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key !== ".") return

      event.preventDefault()
      setOpen((current) => !current)
    }

    window.addEventListener("keydown", toggle)
    return () => window.removeEventListener("keydown", toggle)
  }, [])

  return (
    <>
      <Button
        variant="unstyled"
        size="custom"
        aria-label={"Preview controls, " + (scenarios[scenario] ?? scenario)}
        onClick={() => setOpen(true)}
        className="fixed right-4 bottom-4 z-50 inline-flex items-center gap-2 rounded-full bg-popover px-3 py-2 text-xs font-medium text-fg-muted shadow-menu hover:text-fg focus-ring"
      >
        <SlidersHorizontalIcon size={14} />
        {scenarios[scenario] ?? scenario}
        {log.length > 0 && <span className="rounded-full bg-field px-1.5 tabular-nums">{log.length}</span>}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent size="sm" showClose={false} className="text-sm">
          <SheetHeader className="flex-row items-center justify-between pe-4">
            <div className="grid gap-0.5">
              <SheetTitle>Preview</SheetTitle>
              <span className="text-xs text-fg-muted">
                Made-up data served in this tab. <Kbd>⌘.</Kbd> opens and closes this panel.
              </span>
            </div>
            <IconButton aria-label="Close preview controls" onClick={() => setOpen(false)}>
              <XIcon size={16} />
            </IconButton>
          </SheetHeader>
          <nav aria-label="Preview sections" className="flex flex-wrap gap-1 border-b border-hairline px-4 pb-3">
            {sections.map((section) => (
              <button
                key={section.id}
                type="button"
                aria-current={section.id === tab ? "page" : undefined}
                onClick={() => setTab(section.id)}
                className="rounded-md px-2.5 py-1 text-xs font-medium text-fg-muted hover:bg-hover hover:text-fg aria-current:bg-selected aria-current:text-ink focus-ring"
              >
                {section.label}
              </button>
            ))}
          </nav>
          <SheetBody>{Current && <Current />}</SheetBody>
        </SheetContent>
      </Sheet>
    </>
  )
}
