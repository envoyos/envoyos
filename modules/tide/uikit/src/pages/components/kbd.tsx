import { type KeyboardEvent, useCallback, useState } from "react"

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList
} from "@envoyos/tide-ui/command"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@envoyos/tide-ui/dialog"
import { Kbd, KbdGroup } from "@envoyos/tide-ui/kbd"
import { toast } from "@envoyos/tide-ui/toast"
import { FolderIcon, SearchIcon } from "lucide-react"

import { Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import { PROJECTS } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Kbd",
  group: "Actions",
  order: 3,
  lead: "A key cap for shortcuts."
}

const FOLDER = <FolderIcon aria-hidden="true" />

const SHORTCUTS = [
  { action: "Search", keys: ["⌘", "K"] },
  { action: "New project", keys: ["⌘", "N"] },
  { action: "Assign to me", keys: ["I"] },
  { action: "Move to done", keys: ["⇧", "⌘", "D"] },
  { action: "Go to inbox", keys: ["G", "I"], sequence: true },
  { action: "Close", keys: ["Esc"] }
] as const

const MODIFIERS = { Meta: "⌘", Control: "⌃", Alt: "⌥", Shift: "⇧" } as const

const KEY_NAMES: Record<string, string> = {
  " ": "Space",
  Enter: "↵",
  Escape: "Esc",
  Backspace: "⌫",
  Tab: "⇥",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→"
}

const PROPS = [
  {
    name: "variant",
    type: "\"cap\" | \"soft\" | \"dark\"",
    default: "\"cap\"",
    description: "Dark sits on an ink fill, like a primary button, in either theme."
  },
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "20, 24 or 28px tall."
  },
  { name: "KbdGroup", type: "component", description: "Spaces a combination of keys." }
] as const

function SearchButton() {
  const [open, setOpen] = useState(false)
  const run = useCallback((value: string) => {
    setOpen(false)
    toast(`Opened ${value}`)
  }, [])
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger variant="soft" shortcut="mod+k" className="w-64 justify-start text-fg-muted">
        <SearchIcon aria-hidden="true" />
        Search projects
        <KbdGroup className="ml-auto">
          <Kbd size="sm">⌘</Kbd>
          <Kbd size="sm">K</Kbd>
        </KbdGroup>
      </DialogTrigger>
      <DialogContent showClose={false} className="mt-[12vh] mb-auto w-[min(480px,calc(100%-2rem))]">
        <DialogTitle className="sr-only">Search projects</DialogTitle>
        <Command onAction={run} autoHighlight>
          <CommandInput aria-label="Search projects" placeholder="Search projects…" />
          <CommandEmpty>No projects match.</CommandEmpty>
          <CommandList>
            <CommandGroup>
              <CommandGroupLabel>Projects</CommandGroupLabel>
              {PROJECTS.map((project) => (
                <CommandItem key={project.id} value={project.name} icon={FOLDER}>
                  {project.name}
                  <span className="ms-auto text-[13px] font-normal text-fg-subtle">{project.description}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}

function KeyTester() {
  const [keys, setKeys] = useState<ReadonlyArray<string>>([])
  const press = useCallback((event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Tab") {
      return
    }
    event.preventDefault()
    const held = (Object.keys(MODIFIERS) as ReadonlyArray<keyof typeof MODIFIERS>)
      .filter((modifier) => event.getModifierState(modifier))
      .map((modifier) => MODIFIERS[modifier])
    const key = event.key in MODIFIERS ?
      [] :
      [KEY_NAMES[event.key] ?? (event.key.length === 1 ? event.key.toUpperCase() : event.key)]
    setKeys([...held, ...key])
  }, [])

  return (
    <button
      type="button"
      aria-label="Press a key combination"
      onKeyDown={press}
      className="flex h-28 w-full max-w-[360px] flex-col items-center justify-center gap-3 rounded-xl bg-bg-2 shadow-hairline outline-none focus-ring"
    >
      {keys.length === 0 ?
        <span className="text-sm text-fg-muted">Click here, then press any keys</span> :
        (
          <KbdGroup aria-live="polite">
            {keys.map((key) => (
              <Kbd key={key} size="lg">
                {key}
              </Kbd>
            ))}
          </KbdGroup>
        )}
    </button>
  )
}

export default function KbdPage() {
  return (
    <>
      <Section title="Keys and combinations">
        <Preview height="sm" code={`<KbdGroup>\n  <Kbd>⌘</Kbd>\n  <Kbd>K</Kbd>\n</KbdGroup>`}>
          <KbdGroup>
            <Kbd>⌘</Kbd>
            <Kbd>K</Kbd>
          </KbdGroup>
          <KbdGroup>
            <Kbd>⇧</Kbd>
            <Kbd>⌘</Kbd>
            <Kbd>M</Kbd>
          </KbdGroup>
          <Kbd>Esc</Kbd>
          <Kbd>↵</Kbd>
        </Preview>
      </Section>

      <Section title="Variants and sizes">
        <Preview height="sm">
          <Specimen label="cap">
            <Kbd>⌘</Kbd>
          </Specimen>
          <Specimen label="soft">
            <Kbd variant="soft">⌘</Kbd>
          </Specimen>
          <Specimen label="dark, on ink">
            <span className="inline-flex items-center gap-2 rounded-md bg-ink py-1.5 pr-1.5 pl-3 text-sm font-medium text-on-ink">
              Search
              <KbdGroup>
                <Kbd variant="dark">⌘</Kbd>
                <Kbd variant="dark">K</Kbd>
              </KbdGroup>
            </span>
          </Specimen>
          <Specimen label="cap, on card">
            <span className="rounded-md bg-bg-2 p-2 shadow-card">
              <Kbd>Esc</Kbd>
            </span>
          </Specimen>
          <Specimen label="sm">
            <Kbd size="sm">K</Kbd>
          </Specimen>
          <Specimen label="lg">
            <Kbd size="lg">K</Kbd>
          </Specimen>
        </Preview>
      </Section>

      <Section title="In a button">
        <Preview
          height="sm"
          code={`<DialogTrigger variant="soft" shortcut="mod+k">\n  <SearchIcon /> Search projects\n  <KbdGroup><Kbd>⌘</Kbd><Kbd>K</Kbd></KbdGroup>\n</DialogTrigger>`}
        >
          <SearchButton />
        </Preview>
      </Section>

      <Section title="Shortcut list">
        <Preview
          code={`<li>\n  Move to done\n  <KbdGroup><Kbd>⇧</Kbd><Kbd>⌘</Kbd><Kbd>D</Kbd></KbdGroup>\n</li>`}
        >
          <ul className="w-full max-w-[360px] overflow-hidden rounded-xl bg-bg shadow-card">
            {SHORTCUTS.map((shortcut) => (
              <li
                key={shortcut.action}
                className="flex h-11 items-center justify-between gap-4 px-4 text-sm font-medium [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
              >
                {shortcut.action}
                <KbdGroup>
                  {shortcut.keys.map((key, index) => (
                    <span key={key} className="inline-flex items-center gap-1">
                      {"sequence" in shortcut && index > 0 ?
                        <span className="text-[12px] font-normal text-fg-subtle">then</span> :
                        null}
                      <Kbd>{key}</Kbd>
                    </span>
                  ))}
                </KbdGroup>
              </li>
            ))}
          </ul>
        </Preview>
      </Section>

      <Section title="Live keys">
        <Preview height="sm" code={`<KbdGroup>{keys.map((key) => <Kbd key={key}>{key}</Kbd>)}</KbdGroup>`}>
          <KeyTester />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
