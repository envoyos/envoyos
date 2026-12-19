/**
 * One recipient task at a time. Authorization and transfer controls stay mounted between checks.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessFooter } from "@envoyos/react-host/AccessPanel"
import { identity, IdentityMark } from "@envoyos/react-host/IdentityMark"
import { Button } from "@envoyos/ui/button"
import { ArrowRightIcon, ArrowUpRight, Link2, Link2Off, LockIcon, Pause, RefreshCwIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { ThemeSwitch } from "@envoyos/ui/theme"

import { Composer } from "../components/Composer.tsx"
import { Envelope } from "../components/Envelope.tsx"
import { FileDrop } from "../components/FileDrop.tsx"
import { Reader } from "../components/Reader.tsx"

function OpenLink() {
  const brand = identity?.apps.share

  return (
    <form id="redeem">
      <div className="grid gap-5 p-6 sm:p-8">
        <div className="text-center">
          <Envelope>
            <Link2 />
          </Envelope>
          <h1 className="share-title mt-3">{brand?.title ?? "Shared with you"}</h1>
          <p className="mt-2 text-balance text-fg-muted">
            {brand?.description ?? "If the owner sent you a passphrase, enter it below."}
          </p>
        </div>
        <div className="grid gap-2">
          <label htmlFor="passphrase" className="flex justify-between gap-2 text-[13px] font-medium">
            Passphrase <span className="font-normal text-fg-muted">If required</span>
          </label>
          <div className="relative">
            <LockIcon
              size={16}
              className="pointer-events-none absolute start-3 top-1/2 z-10 -translate-y-1/2 text-fg-muted"
            />
            <Input
              id="passphrase"
              placeholder="Enter passphrase"
              type="password"
              autoComplete="off"
              maxLength={256}
              className="h-10 bg-bg ps-9"
            />
          </div>
        </div>
        <Button type="submit" shape="rounded" size="xl" block>
          Open shared item<ArrowRightIcon className="rtl:rotate-180" />
        </Button>
      </div>
      {identity?.defaults?.invitationHint !== false && (
        <p className="border-t border-hairline bg-bg-2/50 px-5 py-4 text-center text-[13px] text-balance text-fg-muted">
          Invited as a guest?{" "}
          <a
            className="focus-ring inline-flex items-center gap-0.5 rounded-xs font-medium text-fg hover:underline"
            href="/login?app=share"
            target="_blank"
            rel="noopener noreferrer"
          >
            Sign in <ArrowUpRight size={13} />
          </a>{" "}
          and return here.
        </p>
      )}
    </form>
  )
}

/**
 * Shared markup for live and preview sessions. Only the host binds requests.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ShareScreen({ example }: { example?: File | undefined }) {
  return (
    <main className="share-page flex min-h-dvh flex-col bg-bg text-sm text-fg">
      <header className="flex min-h-16 items-center justify-between gap-3 border-b border-hairline px-4 py-3 sm:px-8">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
          <IdentityMark app="share" size={24} />
          <span className="font-semibold tracking-tight wrap-anywhere">{identity?.name ?? "Workspace"}</span>
          <span aria-hidden="true" className="hidden text-border-strong min-[360px]:inline">/</span>
          <span className="hidden font-medium text-fg-muted min-[360px]:inline">Share</span>
        </div>
        <ThemeSwitch className="w-24 shrink-0 sm:w-28" />
      </header>
      <div className="relative isolate flex flex-1 items-center justify-center px-4 pt-8 pb-20 sm:pt-12 sm:pb-24">
        <article className="share-card w-full min-w-0 overflow-hidden rounded-2xl border border-hairline bg-panel wrap-anywhere">
          <fieldset id="controls" aria-label="Shared item" className="min-w-0">
            <OpenLink />
            <Reader />
            <FileDrop example={example} />
            <Composer mode="upload" />
            <div className="flex justify-center px-5 pb-5 has-[button[hidden]]:hidden">
              <Button type="button" variant="secondary" shape="rounded" size="lg" id="retry" hidden>
                <RefreshCwIcon />Retry preview
              </Button>
            </div>
          </fieldset>
          <section id="unavailable" className="px-6 pt-6 text-center">
            <Envelope>
              <Link2Off />
            </Envelope>
            <h1 tabIndex={-1} className="share-title mt-3">Link unavailable</h1>
          </section>
          <section id="recheck" className="grid gap-3 px-6 pt-6 text-center">
            <RefreshCwIcon className="mx-auto text-fg-muted" size={24} />
            <h1 className="share-title">Access check failed</h1>
          </section>
          <div className="share-notice">
            <p
              role="status"
              aria-atomic="true"
              id="message"
              className="text-[13px] leading-5 empty:hidden"
            ></p>
            <Button type="button" variant="secondary" shape="rounded" size="lg" id="pause" hidden>
              <Pause />Pause upload
            </Button>
            <Button type="button" variant="secondary" shape="rounded" size="lg" id="verify" hidden>
              <RefreshCwIcon />Retry access check
            </Button>
          </div>
        </article>
      </div>
      <AccessFooter />
    </main>
  )
}
