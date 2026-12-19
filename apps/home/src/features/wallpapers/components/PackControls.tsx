/**
 * Manage optional official wallpaper files on this device.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { DownloadIcon, Trash2Icon } from "@envoyos/ui/icons"
import { Progress } from "@envoyos/ui/progress"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { useState } from "react"

import type { Preferences } from "../model/catalog.ts"

type Packs = Preferences["packs"]

const labels = { standard: "Standard", ultra: "Ultra HD" }

/** @internal */
export function downloadSize(bytes: number) {
  return (bytes / (1024 * 1024)).toFixed(1) + " MiB"
}

/** @internal */
export function PackStatus({ prefs: p }: { prefs: Preferences }) {
  const { error, retry, dismiss, transfer, cancel, checking, checkedAt, offers, installed } = p.packs
  const [seen, acknowledge] = useState(checkedAt)

  if (error) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-2 border-b border-hairline px-4 py-2 text-xs">
        <p className="min-w-36 flex-1 text-danger">{error}</p>
        <Button variant="secondary" onClick={retry}>Retry</Button>
        <Button variant="ghost" onClick={dismiss}>Dismiss</Button>
      </div>
    )
  }

  if (!transfer) {
    if (!checkedAt || checking || checkedAt === seen) return null

    const updates = offers.filter((offer) => {
      const item = installed.get(offer.id)

      return item?.quality === offer.quality && item.version !== offer.version
    }).length

    return (
      <div role="status" className="flex items-center justify-between gap-2 border-b border-hairline px-4 py-2 text-xs">
        {updates === 0
          ? "No updates available."
          : updates === 1
          ? "One update available."
          : updates + " updates available."}
        <Button variant="ghost" onClick={() => acknowledge(checkedAt)}>Dismiss</Button>
      </div>
    )
  }

  const { id, received, total } = transfer
  const name = p.bundled.find((scene) => scene.id === id)?.name
  const progress = total > 0 ? Math.min(100, received * 100 / total) : null

  return (
    <div className="flex items-center gap-3 border-b border-hairline px-4 py-3">
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs">
          <span className="font-medium">{progress === 100 ? "Verifying" : "Downloading"} {name}</span>
          <span className="tabular-nums text-fg-muted">{downloadSize(received)} of {downloadSize(total)}</span>
        </div>
        <Progress aria-label={"Downloading " + name} size="sm" value={progress} />
      </div>
      <Button variant="secondary" onClick={cancel}>Cancel</Button>
    </div>
  )
}

/** @internal */
export function PackControls({ id, packs }: { id: string; packs: Packs }) {
  const installed = packs.installed.get(id)
  const offers = packs.offers.filter((entry) => entry.id === id)
  const active = packs.transfer?.id === id
  const [selected, choose] = useState<keyof typeof labels>()
  const [removing, confirm] = useState(false)
  const quality = active ? packs.transfer?.quality : selected ?? installed?.quality ?? "standard"
  const offer = offers.find((entry) => entry.quality === quality) ?? offers[0]
  const busy = !!packs.transfer || packs.checking
  const current = installed && offer && installed.quality === offer.quality && installed.version === offer.version
  const action = !installed ? "Download" : offer && installed.quality !== offer.quality
    ? "Download " + labels[offer.quality]
    : "Update"

  return (
    <div className="space-y-3 text-xs">
      {offers.length > 1 && (
        <SegmentedControl
          block
          size="sm"
          aria-label="Download quality"
          disabled={active}
          value={offer?.quality ?? "standard"}
          onValueChange={(next) => {
            if (next === "standard" || next === "ultra") choose(next)
          }}
        >
          {offers.map((entry) => (
            <SegmentedControlItem key={entry.quality} value={entry.quality}>
              {labels[entry.quality]}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      )}
      {installed && (
        <div className="flex flex-wrap items-center justify-between gap-1">
          <span role="status" className="text-fg-muted">
            {offers.length > 1 ? labels[installed.quality] + " on this device" : "On this device"}
          </span>
          <Button variant="ghost" disabled={busy || removing} onClick={() => confirm(true)}>
            <Trash2Icon />Remove download
          </Button>
        </div>
      )}
      {removing && installed
        ? (
          <div className="space-y-2">
            <p>Remove these files from this device? You can download them again.</p>
            <div className="flex gap-2">
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => {
                  confirm(false)
                  packs.remove(id)
                }}
              >
                Remove
              </Button>
              <Button variant="ghost" onClick={() => confirm(false)}>Cancel</Button>
            </div>
          </div>
        )
        : offer && !current
        ? (
          <Button
            className="w-full"
            size="lg"
            aria-label={action}
            aria-description={downloadSize(offer.bytes)}
            variant={installed ? "secondary" : "primary"}
            disabled={busy}
            onClick={() => packs.download(id, offer.quality)}
          >
            <DownloadIcon />
            {active ? "Downloading…" : action}
            <span className="ml-1 tabular-nums font-normal">{downloadSize(offer.bytes)}</span>
          </Button>
        )
        : !offer && !installed && <p className="text-fg-muted">No download available. Check for updates.</p>}
    </div>
  )
}
