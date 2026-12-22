import { it } from "@effect/vitest"
import type * as Store from "@envoyos/preview/Store"
import * as Testing from "@envoyos/preview/Testing"

import * as Access from "../../src/preview/actions/access.ts"
import { actions } from "../../src/preview/actions/Actions.ts"
import * as Domains from "../../src/preview/actions/domains.ts"
import * as Machines from "../../src/preview/actions/machines.ts"
import * as Platform from "../../src/preview/actions/platform.ts"
import * as Release from "../../src/preview/actions/release.ts"
import * as Settings from "../../src/preview/actions/settings.ts"
import * as Activity from "../../src/preview/actions/activity.ts"
import * as Data from "../../src/preview/actions/data.ts"
import * as Execution from "../../src/preview/actions/execution.ts"
import { previewId } from "../../src/preview/ids.ts"
import { storeLayer } from "../../src/preview/install.ts"

const now = Date.UTC(2026, 11, 22, 9)

// Household's cast: Tide, then Drive and Photos among the workers, and two machines.
const tide = "c1a7e0b2-3d4f-4a5b-8c6d-7e8f9a0b1c2d"
const drive = previewId("app", 1)
const photos = previewId("app", 2)
const recipes = previewId("app", 205)
const channel = previewId("channel", 50)
// Domain B: the digest an approval asks for: its run's id without dashes.
const digest = (run: string) => "sha256:" + run.replaceAll("-", "")
const run = (index: number) => previewId("run", index)

// One entry per action, grouped by domain. Each domain adds an entry for every action it defines.
const entries: ReadonlyArray<Store.Entry> = [
  // Domain A: platform, settings and overview
  Platform.changeApp(photos, { revision: 2, action: "rename", name: "Pictures" }),
  Platform.installApp("recipes"),
  Platform.updateApp(drive),
  Platform.rollbackApp(drive),
  Platform.grantCapability(drive, "intelligence.use"),
  Platform.revokeCapability(drive, "intelligence.use"),
  Platform.setAppState(photos, "updating"),
  Platform.setUpdateAvailable(photos, true),
  Platform.submitHostRequest(previewId("receipt", 99_999), { action: "scan" }),
  Platform.setHostState("degraded"),
  Platform.setHostState("online"),
  Domains.addDomain("example.org"),
  Domains.stepDomain("check"),
  Domains.setDomainStage("verify"),
  Domains.stepDomain("confirm"),
  Domains.setDomainStage("none"),
  Release.changeRelease({ action: "check" }),
  Release.setReleaseState("failing"),
  Machines.pairMachine("drive", "Spare laptop"),
  Machines.drainMachine(previewId("machine", 0), true),
  Machines.setMachineOnline(previewId("machine", 1), true),
  Machines.configureMachine(previewId("machine", 0), ["image.checksum"], 3),
  Machines.revokeMachine(previewId("machine", 1)),
  Platform.blockCapability(tide, "mcp", true),
  Platform.pauseSchedule(tide, "schedule-people", 1, true),
  Platform.uninstallApp(recipes),
  Platform.setFault("update", true),
  Settings.savePreference({ app: "*", category: "security", rule: null }),
  Settings.registerChannel(channel, { label: "Work", destination: { kind: "email", address: "alex@work.example" } }),
  Settings.verifyChannel(channel),
  Settings.disableChannel(channel),
  Settings.setTelegram("chat"),
  Settings.setVerification(false),

  // Domain B: execution, activity, access and data. Runs 0 to 6 are running, failed, completed, waiting for
  // approval, reconciling, queued and waiting for capacity.
  Execution.requestApproval(),
  Execution.rejectRun(previewId("approval", 1_000_003), digest(run(1_000_040))),
  Execution.approveRun(previewId("approval", 0), digest(run(3))),
  Execution.setRunStatus(run(2), "failed"),
  Execution.advanceRun(run(0)),
  Execution.retryRun(run(1)),
  Execution.cancelRun(run(5)),
  Execution.resolveJournal(run(4), 1, "retry"),
  Execution.setRunStatus(run(6), "waiting_signal"),
  Execution.signalRun(run(6), 1, "continue"),
  Execution.changePolicy(tide, {
    state: "active",
    revision: 1,
    concurrency: 2,
    capacity: 100,
    startMinute: 0,
    endMinute: 1440,
    timezone: "UTC"
  }),
  Execution.drainQueue(drive, "draining"),
  Execution.backUpQueue(tide, true),
  Execution.pauseSchedule(previewId("schedule", 0), 1, true),
  Execution.removeSchedule(previewId("schedule", 1), 1),
  Execution.skipSchedule(previewId("schedule", 2)),
  Execution.triggerSchedule(previewId("schedule", 2)),
  Execution.saveSchedule(null, 0, {
    app: tide,
    job: "tide.mail.sync",
    input: {},
    rule: { kind: "interval", everyMs: 60_000 }
  }),
  Execution.replayEvent(previewId("event", 0), "Retry after the fix", null),
  Execution.failDelivery(previewId("event", 0), "webhooks"),
  Execution.configureSubscriber("search-index", "paused", 4),
  Execution.changeRule({ _tag: "pause", id: previewId("rule", 0), paused: true, revision: 1 }),
  Activity.readNotification(previewId("notification", 0)),
  Activity.archiveNotification(previewId("notification", 1)),
  Activity.notify("urgent"),
  Activity.readAllNotifications(),
  Access.changeAccess(previewId("invitation", 0), { action: "narrow", revision: 1, actions: ["notes.read"] }),
  Access.inviteGuest("Riley Chen"),
  Access.claimInvitation(previewId("invitation", 1_001)),
  Access.revokeGuest(previewId("invitation", 1)),
  Access.createShare(),
  Access.revokeShare(previewId("share", 0)),
  Access.revokeDevice(previewId("device", 0)),
  Access.revokeSession(previewId("session", 1)),
  Access.rotateCredential(previewId("credential", 0)),
  Data.createBackup(),
  Data.failBackup(1),
  Data.restorePoint(),
  Data.resumeCredentials("agent", 2),
  Data.changeRetention(3, { activity: 30, runs: 90, usage: 400, audit: null, files: 7 }),
  Data.touchRetention(),
  Data.pauseUpload(previewId("upload", 0), true),
  Data.pauseUpload(previewId("upload", 0), false),
  Data.advanceUpload(previewId("upload", 2)),
  Data.failUpload(previewId("upload", 4)),
  Data.completeUpload(previewId("upload", 3)),
  Data.startUpload(),
  Data.setQuota(tide, 9_000_000_000, 8 * 1_073_741_824),
  Data.fillStorage(drive, true),
  Data.moveStorage("local", previewId("resource", 900_000)),
  Data.finishMove(false),
  Data.rebuildSearch(),
  Data.finishRebuild(false),
  Data.addModel("confidential"),
  Data.embedModel(),
  Data.embedModel(),
  Data.embedModel(),
  Data.activateModel("ollama/nomic-embed-text/768"),
  Data.clearCache(),
  Data.failCache()

  // Domain C: observability, intelligence and connections
]

it.effect("every action applies and replays to the same world", () =>
  Testing.checkReplay({ layer: storeLayer("household", now), actions, entries }))
