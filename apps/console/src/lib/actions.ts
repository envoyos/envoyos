/**
 * Available commands are a UI hint. The server checks access and state on every write.
 * @stability unstable
 * @since 0.0.1
 */
import type { Page } from "../features/shell/model/pages.ts"
import { type Entry, state } from "./records.ts"

/**
 * Control labels double as confirmation titles.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const labels = {
  changeRule: "Update automation",
  inviteGuest: "Invite a guest",
  manageHost: "Manage application host",
  changeInstallation: "Edit application",
  simulateAccess: "Check access",
  installationChange: "Manage installation",
  setCapability: "Update access",
  setSchedule: "Update schedule",
  quota: "Edit storage limit",
  changeRetention: "Save retention",
  retry: "Retry run",
  retryStep: "Retry step",
  confirmStep: "Mark delivered",
  cancelWorkflow: "Stop workflow",
  cancel: "Cancel run",
  pause: "Pause schedule",
  resume: "Resume schedule",
  trigger: "Run now",
  workerPolicy: "Edit worker policy",
  drain: "Drain machine",
  enable: "Resume machine",
  approve: "Approve",
  reject: "Reject",
  read: "Mark as read",
  readAll: "Mark all as read",
  test: "Test connection",
  reconnect: "Reconnect Google",
  disconnect: "Disconnect account",
  saveToken: "Save API key",
  connectPosthog: "Connect PostHog",
  connectWorkspace: "Connect workspace",
  connectGoogle: "Connect Google",
  setupAccount: "Choose account",
  denySetup: "Deny access",
  assignBinding: "Save access",
  runTool: "Run tool",
  discoverApi: "Check OAuth settings",
  authorizeApi: "Sign in with OAuth",
  importOpenApi: "Import OpenAPI",
  proposeTools: "Import signed tools",
  publishTools: "Review tool release",
  saveFlow: "Save workflow",
  controlFlow: "Manage workflow",
  resumeTool: "Resume tool",
  previewOperation: "Preview request",
  reviewOperation: "Inspect pending request",
  decideOperation: "Review request",
  discoverTargets: "Load targets",
  addWebhook: "Add webhook",
  rotateWebhook: "Rotate signing key",
  changeWebhook: "Update webhook",
  unbind: "Remove access",
  revoke: "Revoke device",
  unpublish: "Revoke share",
  confirm: "Approve invitation",
  disableGuest: "Disable guest everywhere",
  narrow: "Reduce permissions",
  reset: "Reset demo",
  remove: "Revoke invitation",
  acknowledge: "Acknowledge",
  resolve: "Resolve",
  silence: "Silence for 1 hour",
  close: "Close session",
  addConnection: "Add provider",
  updateConnection: "Update provider",
  testConnection: "Test provider",
  testModel: "Test model",
  checkTelegram: "Check Telegram",
  testNotification: "Send test notification",
  saveProfile: "Save model profile",
  assignRole: "Assign model",
  consentMcp: "Review MCP access",
  revokeClient: "Revoke client",
  stop: "Cancel agent run",
  saveAgent: "Save agent",
  revokeAgent: "Revoke agent",
  pauseAgents: "Update agent access",
  settle: "Reconcile request",
  inviteTelegram: "Connect Telegram",
  disable: "Disable channel",
  previewReplay: "Review deliveries",
  replay: "Replay event",
  redeliver: "Retry delivery",
  quiet: "Set quiet hours",
  clear: "Restore defaults",
  budget: "Save budget",
  removeBudget: "Remove budget",
  activateIndex: "Activate index",
  rebuild: "Rebuild index"
}

/**
 * The record and any operator-supplied values stay together through confirmation.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Change {
  action: keyof typeof labels
  row: Entry
  value: string
  key: string
}

/** Describe the server acknowledgement without promising completion of background work. */
export const receipts: Partial<Record<Change["action"], string>> = {
  retry: "Retry queued",
  retryStep: "Step retry requested",
  confirmStep: "Step marked as delivered",
  cancelWorkflow: "Workflow stop requested",
  cancel: "Cancellation requested",
  pause: "Schedule paused",
  resume: "Schedule resumed",
  trigger: "Run requested",
  drain: "Machine is draining",
  enable: "Machine resumed",
  approve: "Request approved",
  reject: "Request rejected",
  read: "Marked as read",
  readAll: "All messages marked as read",
  test: "Connection check complete",
  disconnect: "Account disconnected",
  unbind: "Access removed",
  revoke: "Device revoked",
  unpublish: "Share revoked",
  confirm: "Invitation approved",
  disableGuest: "Guest disabled",
  narrow: "Permissions reduced",
  remove: "Invitation revoked",
  acknowledge: "Incident acknowledged",
  resolve: "Incident resolved",
  silence: "Alerts silenced for one hour",
  close: "Session closed",
  revokeClient: "Client revoked",
  stop: "Cancellation requested",
  replay: "Replay requested",
  redeliver: "Delivery retry requested"
}

/**
 * Restrict controls to actions with a known target and supported state.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function actions(page: Page, row: Entry): Array<Change["action"]> {
  const status = state(row).toLowerCase()
  switch (page) {
    case "runs":
    case "queues":
      if (["failed", "cancelled", "timed_out"].includes(status)) return row.journaled ? [] : ["retry"]
      if (
        ["running", "queued", "waiting_capacity", "waiting_signal", "waiting_approval", "retrying"].includes(status)
      ) return ["cancel"]
      return []
    case "schedules":
      if (row.deleted) return []
      if (row.paused) return ["resume"]
      if (row.nextAt === null) return row.retrySafe ? ["trigger"] : []
      return row.retrySafe ? ["pause", "trigger"] : ["pause"]
    case "machines":
      return row.revoked ? [] : [row.draining ? "enable" : "drain"]
    case "approvals":
      return status === "pending" ? ["approve", "reject"] : []
    case "accounts":
      if (row.provider === "openapi") return row.state === "disconnected" ? [] : ["disconnect"]
      if (String(row.provider).toLowerCase() === "google") {
        return row.state === "disconnected" ? ["reconnect"] : ["test", "reconnect", "disconnect"]
      }
      return row.state === "disconnected" ? [] : ["test", "disconnect"]
    case "bindings":
      return row.active ? ["unbind"] : []
    case "guests":
      return row.revoked
        ? []
        : [
          ...(!row.confirmed && row.guest && typeof row.expires === "number" && row.expires > Date.now()
            ? ["confirm" as const]
            : []),
          ...(row.confirmed && state(row) === "Active" && Array.isArray(row.actions) && row.actions.length > 1
            ? ["narrow" as const]
            : []),
          ...(row.demo === true ? ["reset" as const] : []),
          ...(row.guest && row.confirmed ? ["disableGuest" as const] : []),
          "remove"
        ]
    case "devices":
      return row.revoked ? [] : ["revoke"]
    case "shares":
      return row.revoked || state(row) === "Expired" ? [] : ["unpublish"]
    case "alerts":
    case "incidents":
      return row.resolved ? [] : [...(row.acknowledged ? [] : ["acknowledge" as const]), "resolve", "silence"]
    case "mcp":
      if (row.section === "Clients" && !row.revoked) return ["revokeClient"]
      return row.section === "Sessions" && !row.closed ? ["close"] : []
    case "agent-runs":
      return ["running", "waiting", "queued", "waiting_children", "waiting_approval"].includes(status) ? ["stop"] : []
    case "notifications":
      return row.disabled ? [] : ["disable"]
    case "events":
      return ["replay"]
    case "search":
      return row.name === "activeModel" && ["fixture-v1", "fixture-v2"].includes(String(row.value)) ? ["rebuild"] : []
    default:
      return []
  }
}
