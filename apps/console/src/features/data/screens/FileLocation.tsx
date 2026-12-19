/**
 * Review the destination and retained copies before moving managed app files.
 * @stability unstable
 * @since 0.0.1
 */
import { useMutation } from "@envoyos/react/Requests"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useEffect, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { failureTag } from "../../../lib/accessFailure.ts"
import { bytes } from "../../../lib/collection.ts"
import { humanize } from "../../../lib/records.ts"
import { moveFiles, placement } from "../atoms/placement.ts"

type Destination = "primary" | "local" | "release"

/** @internal */
export function FileLocation() {
  const { operator, href } = useScreen()
  const result = useAtomValue(placement)
  const refresh = useAtomRefresh(placement)
  const { result: response, submitExit } = useMutation({ registry: operator.runtime.registry, atom: moveFiles })
  const [review, setReview] = useState<{ destination: Destination; revision: string }>()
  const report = Option.getOrUndefined(AsyncResult.value(result))
  const moving = report?.state === "moving"
  useEffect(() => {
    if (!moving) return
    const timer = setInterval(refresh, 3000)
    return () => clearInterval(timer)
  }, [moving, refresh])
  if (result._tag === "Initial") {
    return (
      <Skeleton loading label="Loading file location">
        <section className="mx-3 my-4 grid gap-3 rounded-lg border border-hairline p-4 @min-[720px]:mx-[22px]">
          <h2 className="font-medium">File location</h2>
          <p>New uploads use local disk. Connect R2 or S3</p>
          <div className="flex gap-3 text-xs">
            <span>Local disk</span>
            <span>100 files</span>
            <span>1 GB</span>
          </div>
          <div className="flex gap-2" />
        </section>
      </Skeleton>
    )
  }
  if (!report) {
    return result._tag === "Failure" ? <Button variant="secondary" onClick={refresh}>Retry file location</Button> : null
  }
  if (!report.enabled) return null
  const local = report.destination === "local"
  const next = local ? "primary" : "local"
  const pending = report.files.filter((row) => row.location !== report.destination).reduce(
    (total, row) => total + row.files,
    0
  )
  const location = (id: string) => id === "local" ? "Local disk" : "Connected bucket"
  const choose = (destination: Destination) => setReview({ destination, revision: report.revision })
  const failed = report.state === "failed"
  const release = review?.destination === "release"
  const disabled = response.waiting || result._tag === "Failure"
  return (
    <section className="mx-3 my-4 grid gap-3 rounded-lg border border-hairline p-4 @min-[720px]:mx-[22px]">
      <h2 className="font-medium">File location</h2>
      <p>
        New uploads use {local ? "local disk" : "the connected bucket"}.{" "}
        <a className="underline" href={href("services")}>{report.attached ? "Manage bucket" : "Connect R2 or S3"}</a>
      </p>
      {report.files.map((row) => (
        <p className="flex flex-wrap items-center gap-3 text-xs tabular-nums text-fg-muted" key={row.location}>
          <span className="font-medium text-fg">{location(row.location)}</span>
          <span>{row.files} {row.files === 1 ? "file" : "files"}</span>
          <span>{bytes(row.bytes)}</span>
        </p>
      ))}
      {moving && (
        <p role="status">
          Moving files to {location(report.destination).toLowerCase()}. {pending} remaining. {report.pending > 0 &&
            "Waiting for " + report.pending + (report.pending === 1 ? " upload" : " uploads") + " to finish or expire."}
          {" "}
          You can close this page.
        </p>
      )}
      {failed && (
        <p role="alert">
          File transfer paused. {report.reason && <span title={report.reason}>{humanize(report.reason)}. </span>}
          Check disk space, bucket permissions and your connection. Retry to resume from the last verified file.
        </p>
      )}
      {report.until !== null && (
        <p className="text-fg-muted">
          {report.retained} rollback {report.retained === 1 ? "copy" : "copies"} retained. The first expires{" "}
          {new Date(report.until).toLocaleDateString()}.
        </p>
      )}
      {!moving && (
        <div className="flex flex-wrap gap-2">
          {failed && (
            <Button disabled={disabled} onClick={() => choose(local ? "local" : "primary")}>Retry move</Button>
          )}
          {(report.attached || !local) && (
            <Button variant="secondary" disabled={disabled} onClick={() => choose(next)}>
              {local ? "Move to bucket" : "Move back to disk"}
            </Button>
          )}
          {local && !failed && report.retained > 0 && (
            <Button variant="secondary" disabled={disabled} onClick={() => choose("release")}>
              Release rollback copies
            </Button>
          )}
        </div>
      )}
      {result._tag === "Failure" && <Button variant="secondary" onClick={refresh}>Refresh location</Button>}
      {response._tag === "Failure" && (
        <p role="alert">
          {failureTag(response) === "FreshSignInRequired"
            ? "Sign in again before changing file storage."
            : "Couldn’t change file storage. Refresh and check for unfinished uploads or a host restart."}
        </p>
      )}
      <Dialog
        open={!!review}
        onOpenChange={(open) => {
          if (!open) setReview(undefined)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{release ? "Release rollback copies?" : "Move managed files?"}</DialogTitle>
          </DialogHeader>
          <DialogBody>
            {release ?
              "This ends rollback protection for copies in the bucket. It leaves those files in the bucket. You can then disconnect it in Services." :
              "New uploads will use " + location(review?.destination ?? next).toLowerCase() +
              ". Each file switches only after checksum verification. EnvoyOS keeps the old copy for seven days. Moving files can incur transfer fees."}
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setReview(undefined)}>Cancel</Button>
            <Button
              disabled={disabled || !review || review.revision !== report.revision}
              onClick={() => {
                if (!review) return
                void submitExit({ payload: review }).then(() => {
                  setReview(undefined)
                  refresh()
                })
              }}
            >
              {release ? "Release copies" : "Start move"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
