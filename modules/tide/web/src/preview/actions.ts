// Every action that changes the world, for the store to play saved ones again after a reload.
import type { ActionDef } from "./store.ts"
import {
  abandonExperiment,
  finishExperiment,
  markDone,
  openWindow,
  raiseHealthFlag,
  setTags,
  someoneWaits
} from "./world/growthActions.ts"
import { keepAngle } from "./world/keepAngle.ts"
import { createSuggestion, moveSuggestion, setSuggestionImage } from "./world/moves.ts"
import { makeUnsure, missCycles, startCycle } from "./world/session.ts"
import {
  archiveAccount,
  createAccount,
  deleteAccount,
  renameProfile,
  setPhoto,
  updateAccount,
  updateSettings
} from "./world/setup.ts"
import { addEmptyAccount, arriveSuggestion, clearInbox, publishNext, setCapture } from "./world/toggles.ts"

export const ACTIONS: ReadonlyArray<ActionDef> = [
  renameProfile,
  setPhoto,
  moveSuggestion,
  createSuggestion,
  setSuggestionImage,
  updateSettings,
  createAccount,
  updateAccount,
  archiveAccount,
  deleteAccount,
  arriveSuggestion,
  setCapture,
  clearInbox,
  publishNext,
  addEmptyAccount,
  startCycle,
  makeUnsure,
  missCycles,
  keepAngle,
  openWindow,
  someoneWaits,
  markDone,
  setTags,
  abandonExperiment,
  finishExperiment,
  raiseHealthFlag
].map((action) => action.def)
