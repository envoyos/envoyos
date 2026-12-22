import { it } from "@effect/vitest"
import type * as Store from "@envoyos/preview/Store"
import * as Testing from "@envoyos/preview/Testing"

import { actions } from "../../src/preview/actions/Actions.ts"
import * as Domains from "../../src/preview/actions/domains.ts"
import * as Machines from "../../src/preview/actions/machines.ts"
import * as Platform from "../../src/preview/actions/platform.ts"
import * as Release from "../../src/preview/actions/release.ts"
import * as Settings from "../../src/preview/actions/settings.ts"
import { previewId } from "../../src/preview/ids.ts"
import { storeLayer } from "../../src/preview/install.ts"

const now = Date.UTC(2026, 11, 22, 9)

// Household's cast: Tide, then Drive and Photos among the workers, and two machines.
const tide = "c1a7e0b2-3d4f-4a5b-8c6d-7e8f9a0b1c2d"
const drive = previewId("app", 1)
const photos = previewId("app", 2)
const recipes = previewId("app", 205)
const channel = previewId("channel", 50)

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
  Settings.setVerification(false)

  // Domain B: execution, activity, access and data

  // Domain C: observability, intelligence and connections
]

it.effect("every action applies and replays to the same world", () =>
  Testing.checkReplay({ layer: storeLayer("household", now), actions, entries }))
