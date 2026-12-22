/**
 * Isolate one catalog example without application fixtures.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Card } from "@envoyos/ui/card"
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@envoyos/ui/dialog"
import { HapticsProvider } from "@envoyos/ui/haptics"
import { Popover, PopoverContent, PopoverTrigger } from "@envoyos/ui/popover"
import { ThemeSwitch } from "@envoyos/ui/theme"
import { Toaster } from "@envoyos/ui/toast"
import { useRouterState } from "@tanstack/react-router"
import { MotionConfig } from "motion/react"
import { useState } from "react"

import type { DocPage } from "../registry.ts"

/**
 * Renders a page's examples alone. The `preview` search parameter starts them inside a card, a dialog, a dialog
 * over a card or a popover.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function Preview({ page }: { readonly page: DocPage }) {
  const route = useRouterState({ select: (state) => state.location })
  const initial = new URLSearchParams(route.searchStr).get("preview")
  const [card, setCard] = useState(initial === "card" || initial === "nested")
  const [dialog, setDialog] = useState(initial === "dialog" || initial === "nested")
  const [popup, setPopup] = useState(initial === "popover")
  const examples = (
    <div data-slot="examples" className="grid min-w-0 grid-cols-1 gap-8 text-sm">
      <page.Component />
    </div>
  )
  const content = card ? <Card className="min-w-0 p-3 sm:p-5">{examples}</Card> : examples

  return (
    <MotionConfig reducedMotion="user">
      <HapticsProvider>
        <main className="mx-auto grid max-w-[960px] grid-cols-1 gap-8 bg-bg px-4 py-8 sm:px-8">
          <header className="flex flex-wrap items-center gap-3 border-b border-hairline pb-4">
            <h1 className="mr-auto text-lg font-medium">{page.meta.title}</h1>
            <div role="group" aria-label="Preview surface" className="flex items-center gap-1.5">
              <Button variant="secondary" aria-pressed={card} onClick={() => setCard(!card)}>Card</Button>
              <Dialog open={dialog} onOpenChange={setDialog}>
                <DialogTrigger>Dialog</DialogTrigger>
                <DialogContent morph={false} className="w-[min(768px,calc(100%-2rem))]">
                  <DialogHeader>
                    <DialogTitle>{page.meta.title}</DialogTitle>
                  </DialogHeader>
                  <DialogBody>{dialog && content}</DialogBody>
                </DialogContent>
              </Dialog>
              <Popover open={popup} onOpenChange={setPopup}>
                <PopoverTrigger>Popover</PopoverTrigger>
                <PopoverContent aria-label={page.meta.title} className="w-[min(560px,calc(100vw-2rem))]">
                  {popup && content}
                </PopoverContent>
              </Popover>
            </div>
            <ThemeSwitch className="w-28" />
            <a
              href={route.pathname}
              className="rounded-md px-3 py-1.5 text-sm text-fg-muted hover:bg-hover focus-ring"
            >
              Exit
            </a>
          </header>
          {!dialog && !popup && content}
          <Toaster />
        </main>
      </HapticsProvider>
    </MotionConfig>
  )
}
