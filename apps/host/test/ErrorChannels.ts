/**
 * Type-level guard, checked by the type checker rather than Vitest: every exported Effect and command in apps/host fails only
 * with `HostError` members. Add each new source module to `modules`. Exports generic in their error type are checked
 * below with that type set to `never`, so only the failures they add themselves count.
 */
import type { Effect } from "effect"
import type { Command } from "effect/cli"

import type * as Agent from "../src/Agent.ts"
import type * as AppArchive from "../src/AppArchive.ts"
import type * as AppCatalog from "../src/AppCatalog.ts"
import type * as AppCompose from "../src/AppCompose.ts"
import type * as AppDatabase from "../src/AppDatabase.ts"
import type * as AppDiagnostics from "../src/AppDiagnostics.ts"
import type * as AppImages from "../src/AppImages.ts"
import type * as AppLifecycle from "../src/AppLifecycle.ts"
import type * as AppLogs from "../src/AppLogs.ts"
import type * as AppManagement from "../src/AppManagement.ts"
import type * as AppOperator from "../src/AppOperator.ts"
import type * as AppPoints from "../src/AppPoints.ts"
import type * as AppReconcile from "../src/AppReconcile.ts"
import type * as AppRecovery from "../src/AppRecovery.ts"
import type * as AppRelease from "../src/AppRelease.ts"
import type * as AppReview from "../src/AppReview.ts"
import type * as AppRoutes from "../src/AppRoutes.ts"
import type * as AppSettings from "../src/AppSettings.ts"
import type * as AppSleep from "../src/AppSleep.ts"
import type * as AppStartup from "../src/AppStartup.ts"
import type * as AppState from "../src/AppState.ts"
import type * as ArchiveCredentials from "../src/ArchiveCredentials.ts"
import type * as ArchiveFiles from "../src/ArchiveFiles.ts"
import type * as ArchiveInventory from "../src/ArchiveInventory.ts"
import type * as BrowserKit from "../src/BrowserKit.ts"
import type * as Configuration from "../src/Configuration.ts"
import type * as ConnectionBudget from "../src/ConnectionBudget.ts"
import type * as CoreRelease from "../src/CoreRelease.ts"
import type * as CoreUpdate from "../src/CoreUpdate.ts"
import type * as DiagnosticsHost from "../src/DiagnosticsHost.ts"
import type * as Docker from "../src/Docker.ts"
import type * as DomainDns from "../src/DomainDns.ts"
import type * as DomainProxy from "../src/DomainProxy.ts"
import type * as Domains from "../src/Domains.ts"
import type * as DomainSwitch from "../src/DomainSwitch.ts"
import type * as Environment from "../src/Environment.ts"
import type * as Feed from "../src/Feed.ts"
import type { HostError } from "../src/HostError.ts"
import type * as HostLock from "../src/HostLock.ts"
import type * as HostProviders from "../src/HostProviders.ts"
import type * as HostTick from "../src/HostTick.ts"
import type * as Init from "../src/Init.ts"
import type * as Installation from "../src/Installation.ts"
import type * as Kit from "../src/Kit.ts"
import type * as Lifecycle from "../src/Lifecycle.ts"
import type * as Main from "../src/Main.ts"
import type * as ManagedApps from "../src/ManagedApps.ts"
import type * as ManagedCache from "../src/ManagedCache.ts"
import type * as ManagedInspection from "../src/ManagedInspection.ts"
import type * as Manifest from "../src/Manifest.ts"
import type * as PlatformGuard from "../src/PlatformGuard.ts"
import type * as PointDatabase from "../src/PointDatabase.ts"
import type * as PointRecords from "../src/PointRecords.ts"
import type * as RecoveredApp from "../src/RecoveredApp.ts"
import type * as RecoverKit from "../src/RecoverKit.ts"
import type * as Recovery from "../src/Recovery.ts"
import type * as Replacement from "../src/Replacement.ts"
import type * as ReplacementBrowser from "../src/ReplacementBrowser.ts"
import type * as ReplacementPage from "../src/ReplacementPage.ts"
import type * as RestoreApp from "../src/RestoreApp.ts"
import type * as RestoreState from "../src/RestoreState.ts"
import type * as RestoreWork from "../src/RestoreWork.ts"
import type * as RouteProof from "../src/RouteProof.ts"
import type * as Runtime from "../src/Runtime.ts"
import type * as Setup from "../src/Setup.ts"
import type * as StaticApp from "../src/StaticApp.ts"
import type * as StaticBundle from "../src/StaticBundle.ts"
import type * as Ticks from "../src/Ticks.ts"
import type * as Updates from "../src/Updates.ts"
import type * as Volumes from "../src/Volumes.ts"

type Failure<T> = T extends ReadonlyArray<infer Item> ? Failure<Item>
  : T extends Command.Command<infer _Name, infer _Input, infer _Context, infer E, infer _R> ? E
  : T extends Effect.Effect<infer _A, infer E, infer _R> ? E
  : T extends (...args: ReadonlyArray<any>) => Effect.Effect<infer _A, infer E, infer _R> ? E
  : never

// A generic error type infers as `unknown`. Those exports are instantiated in `generic` instead.
type Foreign<T> = unknown extends Failure<T> ? never : Exclude<Failure<T>, HostError>

type Leaks<M> = { [K in keyof M as [Foreign<M[K]>] extends [never] ? never : K]: Foreign<M[K]> }

type Leaking<Modules> = {
  [K in keyof Modules as [keyof Leaks<Modules[K]>] extends [never] ? never : K]: Leaks<Modules[K]>
}

// ArchiveCatalogue and ArchiveChecks are left out: they run only inside the archive inventory entry, which reports
// every failure itself.
type Modules = {
  Agent: typeof Agent
  AppArchive: typeof AppArchive
  AppCompose: typeof AppCompose
  AppDatabase: typeof AppDatabase
  AppDiagnostics: typeof AppDiagnostics
  AppImages: typeof AppImages
  AppLifecycle: typeof AppLifecycle
  AppLogs: typeof AppLogs
  AppManagement: typeof AppManagement
  AppOperator: typeof AppOperator
  AppPoints: typeof AppPoints
  AppReconcile: typeof AppReconcile
  AppRecovery: typeof AppRecovery
  AppRelease: typeof AppRelease
  AppCatalog: typeof AppCatalog
  AppReview: typeof AppReview
  AppRoutes: typeof AppRoutes
  AppSettings: typeof AppSettings
  AppSleep: typeof AppSleep
  AppStartup: typeof AppStartup
  AppState: typeof AppState
  ArchiveCredentials: typeof ArchiveCredentials
  ArchiveFiles: typeof ArchiveFiles
  ArchiveInventory: typeof ArchiveInventory
  BrowserKit: typeof BrowserKit
  Configuration: typeof Configuration
  ConnectionBudget: typeof ConnectionBudget
  CoreRelease: typeof CoreRelease
  CoreUpdate: typeof CoreUpdate
  DiagnosticsHost: typeof DiagnosticsHost
  Docker: typeof Docker
  DomainDns: typeof DomainDns
  DomainProxy: typeof DomainProxy
  DomainSwitch: typeof DomainSwitch
  Domains: typeof Domains
  Environment: typeof Environment
  Feed: typeof Feed
  HostLock: typeof HostLock
  HostProviders: typeof HostProviders
  HostTick: typeof HostTick
  Init: typeof Init
  Installation: typeof Installation
  Kit: typeof Kit
  Lifecycle: typeof Lifecycle
  Main: typeof Main
  ManagedApps: typeof ManagedApps
  ManagedCache: typeof ManagedCache
  ManagedInspection: typeof ManagedInspection
  Manifest: typeof Manifest
  PlatformGuard: typeof PlatformGuard
  PointDatabase: typeof PointDatabase
  PointRecords: typeof PointRecords
  RecoverKit: typeof RecoverKit
  RecoveredApp: typeof RecoveredApp
  Recovery: typeof Recovery
  Replacement: typeof Replacement
  ReplacementBrowser: typeof ReplacementBrowser
  ReplacementPage: typeof ReplacementPage
  RestoreApp: typeof RestoreApp
  RestoreState: typeof RestoreState
  RestoreWork: typeof RestoreWork
  RouteProof: typeof RouteProof
  Runtime: typeof Runtime
  Setup: typeof Setup
  StaticApp: typeof StaticApp
  StaticBundle: typeof StaticBundle
  Ticks: typeof Ticks
  Updates: typeof Updates
  Volumes: typeof Volumes
}

type Generic = {
  checksum: typeof ArchiveFiles.checksum<never, never>
  exclusive: typeof HostLock.exclusive<void, never, never>
  keep: typeof ArchiveFiles.keep<never, never>
  keepTicking: typeof Ticks.keepTicking<never, never>
  restoreApp: typeof RestoreApp.restoreApp<never>
  runConfiguration: typeof HostProviders.runConfiguration<never>
  runPoint: typeof AppPoints.runPoint<never>
  wakeSleeping: typeof AppSleep.wakeSleeping<never, never>
  withAgentSlot: typeof PlatformGuard.withAgentSlot<never, never>
}

// A failure that is not a HostError names its module and export in the type error here.
export const clean: { modules: Leaking<Modules>; generic: Leaks<Generic> } = { modules: {}, generic: {} }
