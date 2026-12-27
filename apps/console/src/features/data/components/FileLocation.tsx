/**
 * Where app files are kept, and the reviewed move between the server and a bucket.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { useFormat } from "@envoyos/ui/format-provider"
import { CloudIcon, CloudUpload, HardDriveIcon, SettingsIcon, Trash2Icon } from "@envoyos/ui/icons"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Exit, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { RowMenu } from "../../../components/RowMenu.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { humanize } from "../../../lib/humanize.ts"
import { moveStorage, storagePlacementAtom } from "../atoms/storage.ts"

// Why a move stopped, by the reason the server records. Any other reason shows as it is.
const reasons: Readonly<Record<string, string>> = {
  Integrity: "A copied file didn’t match the original",
  Unavailable: "The storage didn’t answer",
  Denied: "The storage refused access",
  Missing: "A file is missing",
  Cleanup: "Old copies couldn’t be removed"
}

type Destination = "primary" | "local" | "release"

const failureText = (result: Parameters<typeof failureMessage>[0]) =>
  failureMessage(result) ?? "Couldn’t change where files are kept. Refresh, and check for unfinished uploads."

const place = (id: string) => id === "local" ? "this server" : "your bucket"

/**
 * One row of the storage card: where new files go, what each place holds and the move between them. Nothing shows when
 * no app stores files.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FileLocation() {
  const format = useFormat()
  const { href } = useScreen()
  const result = useAtomValue(storagePlacementAtom)
  const refresh = useAtomRefresh(storagePlacementAtom)
  const move = useWrite(moveStorage)
  const [review, setReview] = useState<{ destination: Destination; revision: string }>()
  const count = (files: number) => format.number(files) + (files === 1 ? " file" : " files")
  const report = Option.getOrUndefined(AsyncResult.value(result))

  if (result._tag === "Initial") {
    return (
      <Skeleton loading label="Loading where files are kept">
        <SettingsRow icon={<CloudIcon />} title="Files are kept in your bucket" hint="1,000 files, 10 GB" />
      </Skeleton>
    )
  }
  if (!report) {
    return (
      <SettingsRow icon={<CloudIcon />} title="Couldn’t load where files are kept" role="alert">
        <Button variant="secondary" onClick={refresh}>Try again</Button>
      </SettingsRow>
    )
  }
  if (!report.enabled) return null

  const local = report.destination === "local"
  const moving = report.state === "moving"
  const failed = report.state === "failed"
  const stale = result._tag === "Failure"
  const disabled = move.pending || stale || moving
  const choose = (destination: Destination) => setReview({ destination, revision: report.revision })
  const here = report.files.find((row) => row.location === report.destination)
  const elsewhere = report.files.filter((row) => row.location !== report.destination && row.files > 0)
  const remaining = elsewhere.reduce((total, row) => total + row.files, 0)
  const release = review?.destination === "release"

  return (
    <>
      <SettingsRow
        icon={local ? <HardDriveIcon /> : <CloudIcon />}
        title={(moving ? "Moving files to " : "Files are kept ") + (moving ? "" : local ? "on " : "in ") +
          place(report.destination)}
        hint={
          <span className="grid gap-0.5">
            {moving ?
              (
                <span role="status">
                  {count(remaining)} left. {report.pending > 0 && "Waiting for " + report.pending +
                      (report.pending === 1 ? " upload" : " uploads") + " to finish. "}
                  You can close this page.
                </span>
              ) :
              (
                <span>
                  {here ? count(here.files) + ", " + format.bytes(here.bytes) : "No files yet"}
                  {elsewhere.map((row) =>
                    ". " + count(row.files) + " still " + (row.location === "local" ? "on " : "in ") +
                    place(row.location)
                  )}
                </span>
              )}
            {failed && (
              <span role="alert" className="text-danger-fg">
                The move stopped.{" "}
                {report.reason && (reasons[report.reason] ?? humanize(report.reason)) + ". "}Try again after you check
                disk space and your bucket. It carries on from the last file.
              </span>
            )}
            {report.until !== null && !moving && report.retained > 0 && (
              <span>
                {format.number(report.retained)} old {report.retained === 1 ? "copy" : "copies"} kept until{" "}
                {format.date(report.until)}
              </span>
            )}
          </span>
        }
      >
        {stale && <Button variant="secondary" onClick={refresh}>Refresh</Button>}
        {failed && <Button disabled={disabled} onClick={() => choose(local ? "local" : "primary")}>Try again</Button>}
        {!report.attached && local ?
          <a className={buttonVariants({ variant: "secondary" })} href={href("services")}>Add a bucket</a> :
          (
            <RowMenu label="file storage">
              <DropdownMenuItem
                icon={local ? <CloudUpload /> : <HardDriveIcon />}
                disabled={disabled}
                onSelect={() => choose(local ? "primary" : "local")}
              >
                {local ? "Move to bucket…" : "Move to this server…"}
              </DropdownMenuItem>
              <DropdownMenuItem icon={<SettingsIcon />} render={<a href={href("services")} />}>
                Manage bucket
              </DropdownMenuItem>
              {local && !failed && report.retained > 0 && (
                <DropdownMenuItem icon={<Trash2Icon />} disabled={disabled} onSelect={() => choose("release")}>
                  Stop keeping old copies…
                </DropdownMenuItem>
              )}
            </RowMenu>
          )}
      </SettingsRow>
      {review && (
        <Confirm
          title={release ? "Stop keeping old copies?" : "Move files to " + place(review.destination) + "?"}
          action={release ? "Stop keeping copies" : "Start move"}
          danger={release}
          pending={move.pending}
          disabled={disabled || review.revision !== report.revision}
          failure={move.failure && failureText(move.result)}
          onCancel={() => setReview(undefined)}
          onConfirm={() =>
            void move.submit(review).then((exit) => {
              if (Exit.isSuccess(exit)) setReview(undefined)
            })}
        >
          <p>
            {release
              ? "You can no longer undo the move. The copies stay in the bucket, and you can disconnect it in Services."
              : "Each file is checked before it switches, and the old copy stays for seven days. Your bucket provider may charge for the transfer."}
          </p>
        </Confirm>
      )}
    </>
  )
}
