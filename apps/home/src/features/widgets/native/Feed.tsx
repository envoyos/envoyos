/**
 * The latest public events of a GitHub account, or the deployments of a repository.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { DeployIcon, GitCommitVerticalIcon } from "@envoyos/ui/icons"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { ReactNode } from "react"

import { column, Invite, WidgetHead, WidgetRow } from "../components/WidgetParts.tsx"
import { endpoint, type FeedEntry, feeds } from "./feeds.ts"
import type { NativeProps } from "./types.ts"

const families = {
  github: { title: "GitHub", icon: GitCommitVerticalIcon, tone: "text-violet-500" },
  deployments: { title: "Deployments", icon: DeployIcon, tone: "text-teal-500" }
}

const samples: Record<keyof typeof families, ReadonlyArray<FeedEntry>> = {
  github: [
    { name: "studio/journal", caption: "Push" },
    { name: "studio/drive", caption: "Pull request" },
    { name: "studio/notes", caption: "Release" },
    { name: "studio/journal", caption: "Issues" },
    { name: "studio/garden", caption: "Push" },
    { name: "studio/drive", caption: "Create" }
  ],
  deployments: [
    { name: "Production", caption: "main 8a3bf22" },
    { name: "Staging", caption: "dev 129ee15" },
    { name: "Preview", caption: "docs 77c01de" },
    { name: "Production", caption: "main 02fe51a" },
    { name: "Staging", caption: "dev 5b9a0c4" },
    { name: "Preview", caption: "search e81d336" }
  ]
}

function Entries({ entries }: { entries: ReadonlyArray<FeedEntry> }) {
  if (!entries.length) return <p className="text-[13px] opacity-75">Nothing public yet.</p>

  // A short tile fits three rows. The feed never returns more than a tall one fits.
  return (
    <span className="grid grid-cols-1 tall:flex-1 tall:content-start tall:divide-y tall:divide-current/10 short:[&>:nth-child(n+4)]:hidden">
      {entries.map(({ name, caption }, i) => <WidgetRow key={i} name={name} value={caption} />)}
    </span>
  )
}

function PublicEntries({ url }: { url: string }) {
  const atom = feeds(url)
  const status = useAtomValue(atom)
  const retry = useAtomRefresh(atom)
  const entries = Option.getOrUndefined(AsyncResult.value(status))

  if (Array.isArray(entries)) return <Entries entries={entries} />
  if (status._tag !== "Failure") return <p className="text-xs opacity-75">Loading…</p>

  return (
    <div role="status" className="flex flex-wrap items-center gap-2 text-xs">
      Can’t reach GitHub.
      <Button size="xs" variant="secondary" onClick={() => retry()}>Retry</Button>
    </div>
  )
}

/** @internal */
export function Feed({ kind, settings, preview, sample, active, onConfigure }: NativeProps) {
  const { title, icon, tone } = families[kind as keyof typeof families]
  const url = endpoint(kind, settings)
  const connected = Boolean(url) && settings.allowed === "yes"

  function content(): ReactNode {
    if (sample || preview) return <Entries entries={samples[kind as keyof typeof families]} />
    if (connected) return active && <PublicEntries url={url} />

    return (
      <Invite
        icon={icon}
        text={kind === "github" ? "Shows a user’s public activity." : "Shows a public repository’s deployments."}
      >
        <Button size="sm" variant="secondary" onClick={onConfigure}>Connect</Button>
      </Invite>
    )
  }

  return (
    <div className={column}>
      <WidgetHead icon={icon} tone={tone} title={connected ? settings.account : title} />
      {content()}
    </div>
  )
}
