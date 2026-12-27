/**
 * Shared application label for inventory rows and detail screens.
 * @stability unstable
 * @since 0.0.1
 */
import { AppMark } from "@envoyos/react-host/AppLabel"

import type { ApplicationRow } from "../model/application.ts"

/**
 * Display the application name and link only to available web origins. Both links are a line of 24px, the smallest
 * target WCAG 2.2 allows, since the card's own link is drawn by a pseudo-element the target measure ignores.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationIdentity({ app, detail }: { app: ApplicationRow; detail?: string }) {
  const installed = app.installation
  const { host } = app

  return (
    <div className="flex min-w-0 max-w-full items-center gap-3">
      <AppMark app={app.id} large />
      <div className="min-w-0">
        <h2 className="truncate font-semibold text-sm">
          {detail
            ? (
              <a
                data-record=""
                href={detail}
                className="block truncate leading-6 after:absolute after:inset-0 after:rounded-xl"
              >
                {app.name}
              </a>
            )
            : app.name}
        </h2>
        <p className="truncate text-xs leading-6 text-fg-muted">
          {installed && (!installed.web || installed.status !== "active" || !installed.healthy) ? host : host
            ? (
              <a
                className="relative inline-block max-w-full truncate align-top leading-6 hover:text-fg hover:underline underline-offset-2"
                href={installed?.origin ?? "https://" + host}
                target="_blank"
                rel="noopener noreferrer"
              >
                {host}
              </a>
            )
            : app.id}
        </p>
      </div>
    </div>
  )
}
