import { buttonVariants } from "@envoyos/tide-ui/button"
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@envoyos/tide-ui/dialog"
import { Link, Outlet, useRouter, useRouterState } from "@tanstack/react-router"
import { ArrowLeftIcon, XIcon } from "lucide-react"
import { createContext, use, useCallback } from "react"
import { useMediaQuery } from "usehooks-ts"
import { AccountLinks, isAccountSection, SettingsList } from "../components/SettingsNav.tsx"
import { sectionAt } from "../model/sections.ts"

export const SettingsOrigin = createContext<number | null>(null)

export function SettingsFrame() {
  const router = useRouter()
  const origin = use(SettingsOrigin)
  const path = useRouterState({ select: (state) => state.matches.at(-1)?.pathname ?? state.location.pathname })
  const section = sectionAt(path)
  const detail = path.startsWith("/settings/accounts/")
  const desktop = useMediaQuery("(min-width: 768px)")
  const directory = !desktop && !section
  const close = useCallback((open: boolean) => {
    if (open) return
    const index = router.history.location.state.__TSR_index
    if (origin !== null && index > origin) router.history.go(origin - index)
    else void router.navigate({ to: "/home", replace: true })
  }, [router, origin])
  return (
    <Dialog open onOpenChange={close} presentation="dialog">
      <DialogContent
        initialFocus="content"
        showClose={false}
        morph={false}
        className="settings-surface w-full max-md:max-h-dvh max-md:rounded-none max-md:[&>div]:max-h-dvh md:w-[min(960px,calc(100vw-3rem))]"
      >
        <div className="grid h-dvh min-h-0 grid-cols-[minmax(0,1fr)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] md:h-[min(680px,calc(100dvh-4rem))] md:grid-cols-[min(29%,280px)_minmax(0,1fr)] md:py-0">
          <div className="hidden min-h-0 grid-cols-1 md:grid">
            <SettingsList active={section?.to} />
          </div>
          <div className="flex min-h-0 min-w-0 flex-col md:col-start-2">
            <header className="grid h-16 shrink-0 grid-cols-[40px_minmax(0,1fr)_40px] items-center px-3">
              {section && (detail || !desktop || isAccountSection(section.to)) && (
                <Link
                  to={detail ? "/settings/accounts" : "/settings"}
                  aria-label={detail ? "Back to X accounts" : "Back to settings"}
                  className={buttonVariants({ variant: "ghost", size: "icon", shape: "pill" })}
                >
                  <ArrowLeftIcon />
                </Link>
              )}
              <DialogTitle className="col-start-2 text-center font-bold">
                {detail ? "X account" : directory ? "Settings" : section?.label ?? "Account"}
              </DialogTitle>
              <DialogClose aria-label="Close settings" variant="ghost" size="icon" shape="pill">
                <XIcon />
              </DialogClose>
            </header>
            {directory ?
              <SettingsList active={undefined} compact /> :
              (
                <div
                  key={path}
                  className="grid min-h-0 grid-cols-[minmax(0,1fr)] content-start gap-5 overflow-y-auto overscroll-contain px-5 pt-2 pb-8 [scrollbar-width:thin] [scrollbar-gutter:stable_both-edges] md:px-7 md:pt-4"
                >
                  {section ? <Outlet /> : <AccountLinks />}
                </div>
              )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
