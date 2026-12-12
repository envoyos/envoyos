import { useAtomMount, useAtomValue } from "@effect/atom-react/Hooks"
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from "@envoyos/tide-ui/sheet"
import { Outlet } from "@tanstack/react-router"
import type * as Atom from "effect/reactivity/Atom"
import { type ReactNode, useCallback, useState } from "react"
import { SignedIn } from "../../../components/SignedIn.tsx"
import { liveEventAtom } from "../../../lib/live.ts"
import { MentionPeopleSource } from "../../../providers/MentionPeople.tsx"
import { BottomTabs } from "../components/BottomTabs.tsx"
import { CommandPalette, type PaletteLink } from "../components/CommandPalette.tsx"
import { ConnectionNote } from "../components/ConnectionNote.tsx"
import { GoToShortcuts } from "../components/GoToShortcuts.tsx"
import { Sidebar } from "../components/Sidebar.tsx"

interface ShellProps {
  /** How many suggestions wait, from the route, which owns Home's data; read only once someone is signed in. */
  readonly waitingCountAtom: Atom.Atom<number | undefined>
  /** Settings' sections, for the palette. */
  readonly links: ReadonlyArray<PaletteLink>
  /** The Ask tide sheet, mounted once for every screen; it opens through the shared `askSheetAtom`. */
  readonly ask: ReactNode
}

export function AppShell(props: ShellProps) {
  const frame = useCallback(() => <Frame {...props} />, [props])
  return <SignedIn>{frame}</SignedIn>
}

function Frame({ waitingCountAtom, links, ask }: ShellProps) {
  const [menu, setMenu] = useState(false)
  const showMenu = useCallback(() => setMenu(true), [])
  const closeMenu = useCallback(() => setMenu(false), [])
  const waitingCount = useAtomValue(waitingCountAtom)
  const [searching, setSearching] = useState(false)
  const search = useCallback(() => {
    setMenu(false)
    setSearching(true)
  }, [])
  useAtomMount(liveEventAtom)

  return (
    <div className="flex min-h-dvh bg-bg">
      <aside className="sticky top-0 hidden h-dvh w-[76px] shrink-0 overflow-y-auto border-e border-divider [scrollbar-width:thin] md:block lg:w-[252px]">
        <Sidebar waitingCount={waitingCount} onSearch={search} />
      </aside>
      <main className="flex min-w-0 flex-1 flex-col pt-[env(safe-area-inset-top)]">
        <div className="sticky top-0 z-30">
          <ConnectionNote />
        </div>
        <MentionPeopleSource>
          <Outlet />
        </MentionPeopleSource>
      </main>
      <BottomTabs waitingCount={waitingCount} onMenu={showMenu} />
      <Sheet side="left" open={menu} onOpenChange={setMenu}>
        <SheetContent className="max-w-[320px]">
          <SheetHeader>
            <SheetTitle>Menu</SheetTitle>
          </SheetHeader>
          <SheetBody className="p-0">
            <Sidebar waitingCount={waitingCount} onSearch={search} onNavigate={closeMenu} />
          </SheetBody>
        </SheetContent>
      </Sheet>
      <CommandPalette open={searching} onOpenChange={setSearching} links={links} />
      <GoToShortcuts />
      {ask}
    </div>
  )
}
