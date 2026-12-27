/** Every preview action applies and replays to the same world. */
import { it } from "@effect/vitest"
import type * as Store from "@envoyos/preview/Store"
import * as Testing from "@envoyos/preview/Testing"

import * as Access from "../../src/preview/actions/access.ts"
import { actions } from "../../src/preview/actions/Actions.ts"
import * as Activity from "../../src/preview/actions/activity.ts"
import * as agents from "../../src/preview/actions/agents.ts"
import * as connections from "../../src/preview/actions/connections.ts"
import * as Data from "../../src/preview/actions/data.ts"
import * as Domains from "../../src/preview/actions/domains.ts"
import * as Execution from "../../src/preview/actions/execution.ts"
import * as flows from "../../src/preview/actions/flows.ts"
import * as intelligence from "../../src/preview/actions/intelligence.ts"
import * as Machines from "../../src/preview/actions/machines.ts"
import * as observability from "../../src/preview/actions/observability.ts"
import * as Platform from "../../src/preview/actions/platform.ts"
import * as Release from "../../src/preview/actions/release.ts"
import * as Settings from "../../src/preview/actions/settings.ts"
import { setup } from "../../src/preview/actions/setup.ts"
import * as spend from "../../src/preview/actions/spend.ts"
import * as tools from "../../src/preview/actions/tools.ts"
import * as webhooks from "../../src/preview/actions/webhooks.ts"
import { previewId } from "../../src/preview/ids.ts"
import { storeLayer } from "../../src/preview/install.ts"
import { consentId } from "../../src/preview/world/agents.ts"
import { localId } from "../../src/preview/world/localIds.ts"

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
// The household's intelligence records.
const anthropic = "9d1e3f5a-7b9c-4d1e-8f3a-5b7c9d1e3f5a"
const researcher = previewId("agent", 1)
const curator = previewId("agent", 2)

// The household's connections records.
const google = previewId("account", 1)
const github = previewId("account", 2)
const posthog = previewId("account", 3)
const inbox = previewId("binding", 1)
const issues = previewId("binding", 2)
const completedRead = previewId("execution", 1)
const pendingWrite = previewId("execution", 3)

// One entry per action, grouped by domain. Each domain adds an entry for every action it defines.
const entries: ReadonlyArray<Store.Entry> = [
  // Domain A: platform, settings and overview
  Platform.changeApp(photos, { revision: 2, action: "rename", name: "Pictures" }),
  // Tide's first link is to Drive.
  Platform.changeAppLink(tide, previewId("link", 0), { revision: 1, action: "mode", mode: "ask" }),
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
  setup.showSituation("fresh"),
  setup.openSetup(false),
  setup.stageStep("files", "photos", false),
  setup.stageStep("telegram", "@preview_home_bot", true),
  setup.startApply("00000000-0000-4000-8000-000000000501", ["files"]),
  setup.advanceApply(),
  setup.advanceApply(),
  setup.advanceApply(),
  setup.skipStep("axiom", true),
  setup.setUpModels("claude-opus-5-5, claude-haiku-5-5"),
  setup.refuseInstall(true),
  setup.startInstall("00000000-0000-4000-8000-000000000502", "library"),
  setup.advanceInstall(),
  setup.advanceInstall(),
  setup.advanceInstall(),
  setup.showSituation("unlinked"),
  setup.openTelegramLink(),
  setup.awaitTelegram(),
  setup.awaitTelegram(),
  setup.dismissSetup(true),

  // Domain B: execution, activity, access and data. Runs 0 to 6 are running, failed, completed, waiting for
  // approval, reconciling, queued and waiting for capacity.
  Execution.requestApproval(),
  Execution.rejectRun(previewId("approval", 1_000_003), digest(run(1_000_044))),
  Execution.approveRun(previewId("approval", 0), digest(run(3))),
  Execution.setRunStatus(run(2), "failed"),
  Execution.advanceRun(run(0)),
  Execution.retryRun(run(1), "replay-1"),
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
  Execution.configureSubscriber("search", "paused", 4),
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
  Data.failCache(),

  // Domain C: observability, intelligence and connections
  // Observability: rows first, so acknowledging has a report to clear.
  observability.writeLog("tide", "error"),
  observability.recordTrace("tide", true),
  observability.reportError("tide", "Sync account", "Authorization expired"),
  observability.acknowledgeErrors(),
  observability.setFreshness("stale"),
  observability.setDelivery("degraded"),
  observability.setProvider("local"),
  // Intelligence, in an order where each applies to the household world: runs start before a budget blocks them.
  agents.configureAgent(previewId("agent", 1000), {
    app: "photos",
    definition: {
      name: "describer",
      instructions: "Describe new photos",
      profile: "fast",
      privacy: "internal",
      skills: [],
      grants: [],
      maxTurns: 4,
      maxTools: 0,
      maxCost: 100000,
      maxTokens: 2000,
      timeout: 60000,
      retention: 86400000
    }
  }),
  agents.startAgentRun(previewId("agentRun", 1000), researcher),
  agents.advanceAgentRun(previewId("agentRun", 1000)),
  agents.finishAgentRun(previewId("agentRun", 1000), "waiting_approval"),
  agents.cancelAgentRun(previewId("agentRun", 1000)),
  agents.revokeAgent(curator, 1),
  agents.stopAgents(true, null),
  agents.requestMcpConsent(consentId(2), "Editor"),
  agents.addMcpClient(previewId("mcpClient", 1000), "", {
    request: consentId(2),
    ongoing: true,
    scopes: [{ app: "tide", resources: true, prompts: true }],
    system: ["system.apps"],
    changes: "allow",
    discovery: "dynamic",
    grants: []
  }),
  agents.setMcpChanges(previewId("mcpClient", 1000), "ask"),
  agents.denyMcpConsent(consentId(1)),
  agents.closeMcpSession(previewId("mcpSession", 1)),
  agents.removeMcpClient(previewId("mcpClient", 1)),
  intelligence.connectProvider(previewId("provider", 1000), "google", "Google"),
  intelligence.failProvider(anthropic, true),
  intelligence.changeProvider(anthropic, { rotate: true }),
  intelligence.testProvider(anthropic),
  intelligence.disconnectProvider(previewId("provider", 1000)),
  intelligence.saveProfile({
    name: "notes-draft",
    model: "claude-haiku-5-5",
    provider: "anthropic",
    apps: [],
    aliases: [],
    modes: ["text"],
    enabled: true,
    privacy: ["internal"],
    context: 96000,
    maxTokens: 2000,
    streaming: true
  }),
  intelligence.enableModel("research", true),
  intelligence.assignRole({ app: "photos", role: "classification", previous: null, profile: "fast" }),
  spend.setBudget(previewId("budget", 1000), { period: "day", limit: 1_000_000 }),
  spend.breachBudget(previewId("budget", 2)),
  spend.removeBudget(previewId("budget", 1000)),
  spend.settleRequest(previewId("aiRequest", 2), 2400),
  spend.recordEvaluation({
    id: previewId("aiRequest", 9500),
    created: now,
    app: "tide",
    report: [{ profile: "fast", name: "Draft a reply", duration: 640, success: false, reason: "Too short" }]
  }),
  intelligence.publishInstruction({
    kind: "skill",
    name: "summarize",
    description: "Summarize recent activity",
    revision: 0,
    enabled: true,
    scope: "system",
    apps: ["tide"],
    content: "Summarize what changed since the last cycle."
  }),
  intelligence.rememberMemory(previewId("aiRequest", 9200), {
    app: "tide",
    scope: "personal",
    category: "preferences",
    content: "Replies go out after 9am.",
    source: "Owner",
    confidence: 1,
    inferred: false,
    pinned: false,
    revision: 0
  }),
  intelligence.changeMemory(previewId("aiRequest", 9100), 1, "pin"),

  // Connections, in an order where each applies to the household world.
  connections.connectAccount("posthog", "Analytics", "https://eu.posthog.com", false),
  connections.reauthorizeAccount(google),
  connections.degradeAccount(posthog),
  connections.testAccount(github),
  connections.renameAccount(github, "Work GitHub", "Repositories"),
  tools.runTool(inbox, 1, "google.gmail.messages.list", { q: "is:unread" }, "replay-1", "owner"),
  tools.decideTool(pendingWrite, "sha256:0000000d00004000", "approve"),
  tools.resumeTool(pendingWrite),
  tools.loseTool(completedRead),
  tools.decideTool(completedRead, "sha256:0000000d00004000", "confirmed"),
  connections.createBinding({
    app: "photos",
    slot: "account",
    connection: github,
    kind: "repository",
    target: "12345678",
    operations: ["github.issues.list"]
  }),
  connections.removeBinding(issues, 2, "github.issues.create"),
  connections.requestSetup("library", "calendar"),
  connections.denySetup(localId("setup", 1)),
  tools.proposeTools("triage"),
  tools.publishTools(localId("package", 2), "example-triage-2", "activate"),
  connections.importApi("Status page", "https://status.example.com", [{
    id: "openapi.status.getStatus",
    description: "Read the status",
    method: "GET",
    path: "/status",
    auth: "",
    query: [],
    params: [],
    properties: {},
    required: []
  }], false),
  flows.saveFlow(previewId("flow", 2), "Digest", [completedRead], { kind: "manual" }, "pause"),
  flows.controlFlow(previewId("flow", 1), "run"),
  flows.advanceFlows(),
  tools.scheduleSync(inbox, 1, "google.gmail.messages.get", 3_600_000),
  tools.changeSync(localId("sync", 1), "pause"),
  webhooks.createWebhook("Relay", ["release.published"], {
    app: "drive",
    destination: "https://hooks.example.com/relay"
  }),
  webhooks.configureWebhook(previewId("webhook", 1), false, 2),
  webhooks.rotateWebhook(previewId("webhook", 2)),
  webhooks.deliverWebhook(previewId("webhook", 2), true),
  webhooks.redeliver(previewId("webhookDelivery", 11), "retry"),
  connections.expireAccount(google),
  connections.disconnectAccount(posthog),
  connections.clearConnections()
]

it.effect("every action applies and replays to the same world", () =>
  Testing.checkReplay({ layer: storeLayer("household", now), actions, entries }))
