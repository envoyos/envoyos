import { TZDate } from "@date-fns/tz"
import { useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { flagLine, type HealthToday } from "@envoyos/tide-domain/health/Health"
import { buttonVariants } from "@envoyos/tide-ui/button"
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@envoyos/tide-ui/sheet"
import { HealthBanner } from "@envoyos/tide-ui/tide/home/health-banner"
import { Link } from "@tanstack/react-router"
import { format } from "date-fns"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useCallback, useMemo, useState } from "react"
import { scopedAccountsAtom } from "../../../atoms/accounts.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { useAccountRef } from "../../../hooks/useAccountRef.ts"
import { useNow } from "../../../hooks/useNow.ts"
import { healthTodayAtom } from "../atoms/health.ts"
import { bannerOf } from "../model/health.ts"

const HIDDEN_KEY = "tide:health:hidden"

interface Hidden {
  readonly day: string
  readonly accounts: ReadonlyArray<string>
}

// Hidden banners last the day they were hidden on, in this browser only: a convenience, so storage may fail.
const readHidden = (): Hidden => {
  try {
    const saved = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "{}") as Partial<Hidden>
    return { day: saved.day ?? "", accounts: saved.accounts ?? [] }
  } catch {
    return { day: "", accounts: [] }
  }
}

const saveHidden = (hidden: Hidden) => {
  try {
    localStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden))
  } catch {
    // Not kept past this page: it shows again on the next load.
  }
}

function AccountBanner({ account, today, onHide }: {
  readonly account: Account
  readonly today: HealthToday
  readonly onHide: (account: Account) => void
}) {
  const ref = useAccountRef(account)
  const [open, setOpen] = useState(false)
  const why = useCallback(() => setOpen(true), [])
  const hide = useCallback(() => onHide(account), [account, onHide])
  const banner = bannerOf(today.flags)
  const search = useMemo(() => ({ account: account.id }), [account.id])
  if (banner === null) return null
  return (
    <>
      <HealthBanner
        account={ref}
        line={flagLine(account.handle, banner.lead)}
        others={banner.others}
        onWhy={why}
        onDismiss={hide}
      />
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>@{account.handle} today</SheetTitle>
            <SheetDescription>What tide noticed, and why it may be.</SheetDescription>
          </SheetHeader>
          <SheetBody className="flex flex-col gap-4">
            <ul className="flex list-disc flex-col gap-1.5 ps-5 text-[14px] leading-5 text-fg">
              {today.flags.map((flag) => <li key={flag.code}>{flagLine(account.handle, flag)}</li>)}
            </ul>
            <p className="text-[14px] leading-5 text-pretty text-fg">
              {today.explanation ??
                "No explanation yet. tide's models write one within the day, when they are on and within budget."}
            </p>
            <Link
              to="/growth/health"
              search={search}
              className={buttonVariants({ variant: "secondary", size: "sm", className: "self-start" })}
            >
              See its health over four weeks
            </Link>
          </SheetBody>
        </SheetContent>
      </Sheet>
    </>
  )
}

/**
 * Growth's health banners: one quiet line for each account shown with a flag today, leading with the most telling one,
 * each opening the explanation in a sheet and hidden until tomorrow on its close button. Nothing when all is well.
 */
export function HealthBanners({ picked }: { readonly picked: string | undefined }) {
  const accounts = useAtomValue(scopedAccountsAtom)
  const health = useAtomValue(healthTodayAtom)
  const settings = useAtomValue(settingsAtom)
  const now = useNow(60_000)
  const [saved, setSaved] = useState(readHidden)
  const day = format(new TZDate(now, AsyncResult.isSuccess(settings) ? settings.value.timeZone : "UTC"), "yyyy-MM-dd")
  const hidden = useMemo(() => saved.day === day ? saved.accounts : [], [day, saved])
  const hide = useCallback((account: Account) => {
    const next = { day, accounts: [...hidden, account.id] }
    saveHidden(next)
    setSaved(next)
  }, [day, hidden])
  if (!AsyncResult.isSuccess(accounts) || !AsyncResult.isSuccess(health)) return null
  const shown = accounts.value.flatMap((account) => {
    if (picked && account.id !== picked) return []
    const today = health.value.find((each) => each.accountId === account.id)
    return today === undefined || hidden.includes(account.id) || bannerOf(today.flags) === null ?
      [] :
      [{ account, today }]
  })
  if (shown.length === 0) return null
  return (
    <section aria-label="Account health" className="flex flex-col gap-2">
      {shown.map(({ account, today }) => (
        <AccountBanner key={account.id} account={account} today={today} onHide={hide} />
      ))}
    </section>
  )
}
