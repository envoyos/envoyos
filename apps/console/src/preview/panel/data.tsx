/**
 * The panel's Data section: take, fail and restore backups, resume suspended credentials, fill an app's storage,
 * drive uploads and processing jobs, move files, make the retention revision stale, rebuild search and build a model,
 * and clear or fail the cache. Every control dispatches an action from `actions/data.ts`.
 * @stability unstable
 * @since 0.0.1
 */
import { stateAtom, worldOf } from "@envoyos/preview/PanelAtoms"
import { Act, Choice, Group, RecordPicker, Row } from "@envoyos/preview/PanelControls"
import { useAtomValue } from "@envoyos/react/Runtime"
import { useState } from "react"

import {
  activateModel,
  addModel,
  advanceUpload,
  clearCache,
  completeUpload,
  createBackup,
  embedModel,
  failBackup,
  failCache,
  failUpload,
  fillStorage,
  finishMove,
  finishRebuild,
  moveStorage,
  pauseUpload,
  rebuildSearch,
  restorePoint,
  resumeCredentials,
  startUpload,
  touchRetention
} from "../actions/data.ts"
import { listedUploads } from "../world/data.ts"
import type { World } from "../world/World.ts"
import { ButtonRow } from "./ButtonRow.tsx"
import { usePicked } from "./usePicked.ts"

// The reporter's failure reasons, as the Backups page explains them.
const reasons = [
  { value: "1", label: "Out of disk space" },
  { value: "2", label: "Kit mismatch" },
  { value: "3", label: "Reader credentials" },
  { value: "4", label: "Database" },
  { value: "6", label: "Repository" }
] as const

function Backups({ world }: { readonly world: World }) {
  const [reason, setReason] = useState<typeof reasons[number]["value"]>("1")

  return (
    <Group title="Backups" hint="A restore leaves agent, program and sync credentials suspended until resumed.">
      <ButtonRow>
        <Act entry={createBackup()}>Back up now</Act>
        <Act entry={restorePoint()}>Restore a point</Act>
      </ButtonRow>
      <Row label="Fail the snapshot">
        <Choice label="Failure" value={reason} options={reasons} onChange={setReason} />
      </Row>
      <ButtonRow>
        <Act entry={failBackup(Number(reason))} tone="danger">Fail the backup</Act>
      </ButtonRow>
      {world.data.suspended.length > 0 && (
        <ButtonRow>
          {world.data.suspended.map((service) => (
            <Act key={service.service} entry={resumeCredentials(service.service, service.suspended)}>
              Resume {service.service}
            </Act>
          ))}
        </ButtonRow>
      )}
    </Group>
  )
}

function Storage({ world }: { readonly world: World }) {
  const { allocations, placement } = world.data
  const [allocation, pick] = usePicked(allocations, (each) => each.id)

  return (
    <Group title="Storage" hint="Near quota shows the warning on Storage and the app's page.">
      <RecordPicker
        label="App"
        records={allocations}
        id={(each) => each.id}
        describe={(each) => each.app}
        value={allocation?.id}
        onChange={pick}
      />
      {allocation && (
        <ButtonRow>
          <Act entry={fillStorage(allocation.id, true)}>Fill near quota</Act>
          <Act entry={fillStorage(allocation.id, false)}>Free space</Act>
        </ButtonRow>
      )}
      {placement.enabled && (
        <ButtonRow>
          <Act entry={moveStorage("local", placement.revision)}>Move files to local</Act>
          <Act entry={finishMove(false)}>Finish the move</Act>
          <Act entry={finishMove(true)} tone="danger">Fail the move</Act>
        </ButtonRow>
      )}
    </Group>
  )
}

function Uploads({ world }: { readonly world: World }) {
  const uploads = listedUploads(world.data).slice(0, 30)
  const [upload, pick] = usePicked(uploads, (each) => each.id)

  return (
    <Group title="Uploads" hint="Each step is a live event, so Uploads updates without a reload.">
      <ButtonRow>
        <Act entry={startUpload()}>Start an upload</Act>
      </ButtonRow>
      <RecordPicker
        label="Upload"
        records={uploads}
        id={(each) => each.id}
        describe={(each) => each.name + ": " + each.state}
        value={upload?.id}
        onChange={pick}
      />
      {upload?.section === "Transfer" && (
        <ButtonRow>
          <Act entry={pauseUpload(upload.id, true)}>Pause</Act>
          <Act entry={pauseUpload(upload.id, false)}>Resume</Act>
          <Act entry={completeUpload(upload.id)}>Complete</Act>
        </ButtonRow>
      )}
      {upload?.section === "Processing" && (
        <ButtonRow>
          <Act entry={advanceUpload(upload.id)}>Advance</Act>
          <Act entry={failUpload(upload.id)} tone="danger">Fail</Act>
        </ButtonRow>
      )}
    </Group>
  )
}

function Search({ world }: { readonly world: World }) {
  const building = world.data.models.find((model) => model.state === "building")

  return (
    <Group title="Search" hint="A building model fills its coverage 500 documents per step.">
      <ButtonRow>
        <Act entry={rebuildSearch()}>Rebuild the index</Act>
        <Act entry={finishRebuild(false)}>Finish the rebuild</Act>
        <Act entry={finishRebuild(true)} tone="danger">Fail the rebuild</Act>
      </ButtonRow>
      <ButtonRow>
        <Act entry={addModel("confidential")}>Build a new model</Act>
        {building && <Act entry={embedModel()}>Embed the next documents</Act>}
        {building && <Act entry={activateModel(building.key)}>Switch to it</Act>}
      </ButtonRow>
    </Group>
  )
}

function Maintenance() {
  return (
    <Group title="Retention and cache" hint="A stale revision makes Save on Retention show the conflict.">
      <ButtonRow>
        <Act entry={touchRetention()}>Change retention elsewhere</Act>
        <Act entry={clearCache()}>Clear the cache</Act>
        <Act entry={failCache()} tone="danger">Fail the remote cache</Act>
      </ButtonRow>
    </Group>
  )
}

/**
 * The Data section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DataSection() {
  const world = worldOf<World>(useAtomValue(stateAtom))

  return (
    <>
      <Backups world={world} />
      <Storage world={world} />
      <Uploads world={world} />
      <Search world={world} />
      <Maintenance />
    </>
  )
}
