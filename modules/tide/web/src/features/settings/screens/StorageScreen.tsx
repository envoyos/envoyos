import { StorageUsage } from "@envoyos/tide-domain/media/StoredMedia"
import { SettingsRow, SettingsSection } from "@envoyos/tide-ui/tide/settings/settings-section"
import { formatBytes, UsageBar, type UsagePart } from "@envoyos/tide-ui/tide/settings/usage-bar"
import { ImageIcon, ImagesIcon } from "lucide-react"
import { useMemo } from "react"
import { appName } from "../../../lib/identity.ts"
import { storageAtom } from "../atoms/settings.ts"
import { Loaded } from "../components/Loaded.tsx"

const DRAFTS = <ImageIcon />
const POSTS = <ImagesIcon />
const MB = 1024 * 1024

const SAMPLE = new StorageUsage({
  usedBytes: 120 * MB,
  limitBytes: 1024 * MB,
  drafts: { count: 10, bytes: 20 * MB },
  posts: { count: 40, bytes: 100 * MB }
})

const images = (count: number) => `${count} ${count === 1 ? "image" : "images"}`

/** What tide keeps for the user in its storage, against their limit: draft images and copies of their own posts'. */
export function StorageScreen() {
  return (
    <SettingsSection
      title="Image storage"
      description={`Private images stored by ${appName}.`}
    >
      <Loaded atom={storageAtom} sample={SAMPLE} what="your storage">{renderUsage}</Loaded>
    </SettingsSection>
  )
}

function renderUsage(usage: StorageUsage) {
  return <Usage usage={usage} />
}

function Usage({ usage }: { readonly usage: StorageUsage }) {
  const parts = useMemo<ReadonlyArray<UsagePart>>(() => [
    { key: "drafts", label: "Draft images", value: usage.drafts.bytes, colour: "var(--color-chart-1)" },
    { key: "posts", label: "Your posts' images", value: usage.posts.bytes, colour: "var(--color-chart-2)" }
  ], [usage])
  return (
    <>
      <div className="py-4 shadow-[inset_0_-1px_0_var(--color-hairline)]">
        <UsageBar parts={parts} limit={usage.limitBytes} />
      </div>
      <SettingsRow
        icon={DRAFTS}
        title="Draft images"
        description={`${images(usage.drafts.count)}, ${formatBytes(usage.drafts.bytes)}.`}
      />
      <SettingsRow
        icon={POSTS}
        title="Your posts' images"
        description={`${images(usage.posts.count)}, ${formatBytes(usage.posts.bytes)}`}
      />
      {usage.usedBytes < usage.limitBytes ?
        null :
        (
          <output className="mb-3.5 block rounded-[10px] bg-danger-tint px-3 py-2.5 text-[13px] leading-[18px] text-danger-fg">
            Storage is full. New draft images and copies wait until there's room.
          </output>
        )}
    </>
  )
}
