/**
 * Every drawing grouped by subject, for galleries that show the whole set. Importing this module bundles every
 * drawing, so screens import the drawing components they render instead.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentType } from "react"

import type { IllustrationProps } from "../illustration.tsx"
import {
  IllustrationAudit,
  IllustrationEncryption,
  IllustrationFirewall,
  IllustrationInvites,
  IllustrationPasskeys,
  IllustrationPeople,
  IllustrationPermissions,
  IllustrationRecovery,
  IllustrationSecrets,
  IllustrationSessions,
  IllustrationTokens,
  IllustrationVerified
} from "./identity.tsx"
import {
  IllustrationBandwidth,
  IllustrationCache,
  IllustrationCompute,
  IllustrationContainers,
  IllustrationDomains,
  IllustrationNetwork,
  IllustrationQueue,
  IllustrationRegions,
  IllustrationReplicas,
  IllustrationRouting,
  IllustrationServers,
  IllustrationVolumes
} from "./infrastructure.tsx"
import {
  IllustrationArchive,
  IllustrationAudio,
  IllustrationDownloads,
  IllustrationFolders,
  IllustrationNotes,
  IllustrationPhotos,
  IllustrationSharing,
  IllustrationSheets,
  IllustrationSites,
  IllustrationSlides,
  IllustrationUploads,
  IllustrationVideo
} from "./library.tsx"
import {
  IllustrationBilling,
  IllustrationComplete,
  IllustrationFailed,
  IllustrationMaintenance,
  IllustrationMigration,
  IllustrationOffline,
  IllustrationPaused,
  IllustrationProcessing,
  IllustrationQuota,
  IllustrationSetup,
  IllustrationSync,
  IllustrationWelcome
} from "./lifecycle.tsx"
import {
  IllustrationAlerts,
  IllustrationBuilds,
  IllustrationEvents,
  IllustrationIncidents,
  IllustrationLatency,
  IllustrationMetrics,
  IllustrationMonitoring,
  IllustrationReleases,
  IllustrationRollback,
  IllustrationSchedules,
  IllustrationTraces,
  IllustrationUptime
} from "./operations.tsx"
import {
  IllustrationAccess,
  IllustrationActivity,
  IllustrationAnalytics,
  IllustrationBackups,
  IllustrationCalendar,
  IllustrationConnections,
  IllustrationDeployments,
  IllustrationDocuments,
  IllustrationInbox,
  IllustrationLogs,
  IllustrationProjects,
  IllustrationSearch,
  IllustrationStorage,
  IllustrationTerminal,
  IllustrationViews,
  IllustrationWorkflows
} from "./workspace.tsx"

/**
 * Drawings by group, then by their stable name.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export const catalog = {
  Workspace: {
    Projects: IllustrationProjects,
    Documents: IllustrationDocuments,
    Views: IllustrationViews,
    Storage: IllustrationStorage,
    Inbox: IllustrationInbox,
    Activity: IllustrationActivity,
    Search: IllustrationSearch,
    Deployments: IllustrationDeployments,
    Workflows: IllustrationWorkflows,
    Access: IllustrationAccess,
    Logs: IllustrationLogs,
    Connections: IllustrationConnections,
    Analytics: IllustrationAnalytics,
    Backups: IllustrationBackups,
    Calendar: IllustrationCalendar,
    Terminal: IllustrationTerminal
  },
  Infrastructure: {
    Servers: IllustrationServers,
    Compute: IllustrationCompute,
    Containers: IllustrationContainers,
    Network: IllustrationNetwork,
    Domains: IllustrationDomains,
    Cache: IllustrationCache,
    Queue: IllustrationQueue,
    Volumes: IllustrationVolumes,
    Replicas: IllustrationReplicas,
    Regions: IllustrationRegions,
    Routing: IllustrationRouting,
    Bandwidth: IllustrationBandwidth
  },
  Operations: {
    Monitoring: IllustrationMonitoring,
    Metrics: IllustrationMetrics,
    Traces: IllustrationTraces,
    Alerts: IllustrationAlerts,
    Incidents: IllustrationIncidents,
    Uptime: IllustrationUptime,
    Latency: IllustrationLatency,
    Events: IllustrationEvents,
    Schedules: IllustrationSchedules,
    Releases: IllustrationReleases,
    Rollback: IllustrationRollback,
    Builds: IllustrationBuilds
  },
  Identity: {
    Passkeys: IllustrationPasskeys,
    Sessions: IllustrationSessions,
    Permissions: IllustrationPermissions,
    Secrets: IllustrationSecrets,
    Verified: IllustrationVerified,
    Invites: IllustrationInvites,
    Audit: IllustrationAudit,
    Encryption: IllustrationEncryption,
    Recovery: IllustrationRecovery,
    Firewall: IllustrationFirewall,
    Tokens: IllustrationTokens,
    People: IllustrationPeople
  },
  Library: {
    Folders: IllustrationFolders,
    Photos: IllustrationPhotos,
    Video: IllustrationVideo,
    Audio: IllustrationAudio,
    Sharing: IllustrationSharing,
    Uploads: IllustrationUploads,
    Downloads: IllustrationDownloads,
    Notes: IllustrationNotes,
    Sheets: IllustrationSheets,
    Slides: IllustrationSlides,
    Sites: IllustrationSites,
    Archive: IllustrationArchive
  },
  Lifecycle: {
    Welcome: IllustrationWelcome,
    Setup: IllustrationSetup,
    Migration: IllustrationMigration,
    Sync: IllustrationSync,
    Processing: IllustrationProcessing,
    Complete: IllustrationComplete,
    Maintenance: IllustrationMaintenance,
    Offline: IllustrationOffline,
    Paused: IllustrationPaused,
    Failed: IllustrationFailed,
    Quota: IllustrationQuota,
    Billing: IllustrationBilling
  }
} satisfies Record<string, Record<string, ComponentType<IllustrationProps>>>

/**
 * The stable name of any drawing in the catalog.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export type IllustrationName = { [Group in keyof typeof catalog]: keyof (typeof catalog)[Group] }[keyof typeof catalog]
