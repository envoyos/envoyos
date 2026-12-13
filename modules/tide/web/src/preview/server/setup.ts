// The mock API's groups for the person's setup: their name and storage, accounts, settings, sessions, devices and
// pairing, the overlay, security log, Telegram, the agent's MCP config, uploads from the extension and links to stored
// images.
import { AccountOverview } from "@envoyos/tide-domain/accounts/Account"
import { progressOf } from "@envoyos/tide-domain/accounts/GoalProgress"
import { TideApi } from "@envoyos/tide-domain/Api"
import { McpConfig } from "@envoyos/tide-domain/api/McpApi"
import { TelegramLink, TelegramLinkCode } from "@envoyos/tide-domain/api/TelegramApi"
import { IngestReceipt } from "@envoyos/tide-domain/capture/Capture"
import { Device, DeviceAccount, DeviceIdentity, NewDevice } from "@envoyos/tide-domain/devices/Device"
import { Pairing, PAIRING_MINUTES, pairingCodeFrom } from "@envoyos/tide-domain/devices/Pairing"
import { Conflict, InvalidRequest, NotFound } from "@envoyos/tide-domain/Errors"
import type { CaptureId, DeviceId } from "@envoyos/tide-domain/Ids"
import { MediaLink } from "@envoyos/tide-domain/media/StoredMedia"
import { briefOf } from "@envoyos/tide-domain/memory/Memory"
import { OverlayAnswer } from "@envoyos/tide-domain/overlay/Overlay"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Layer from "effect/Layer"
import * as Schema from "effect/Schema"
import { previewId } from "../world/ids.ts"
import { securityLogOf, storageOf } from "../world/security.ts"
import { nextNumber } from "../world/sequence.ts"
import {
  archiveAccount,
  createAccount,
  deleteAccount,
  renameProfile,
  setPhoto,
  updateAccount,
  updateSettings
} from "../world/setup.ts"
import { SERVER_MONTH_USD } from "../world/spend.ts"
import { pageOf, requireAccount } from "./lookups.ts"
import { Preview } from "./Preview.ts"

const HOUR = 3_600_000

const MeHandlers = HttpApiBuilder.group(
  TideApi,
  "me",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handleAll({
      photo: () => Effect.sync(() => ({ image: preview.world.photo ?? null })),
      setPhoto: ({ payload }) =>
        Effect.sync(() => {
          preview.act(
            setPhoto(payload.image === null ? null : Schema.encodeSync(Schema.Uint8ArrayFromBase64)(payload.image))
          )
        }),
      storage: () => Effect.sync(() => storageOf(preview.world)),
      rename: ({ payload }) =>
        Effect.sync(() => {
          preview.act(renameProfile(payload.name))
          return preview.world.user
        })
    })
  })
)

const AccountsHandlers = HttpApiBuilder.group(
  TideApi,
  "accounts",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview
    const accounts = () => preview.world.accounts

    return handlers.handleAll({
      list: ({ query }) =>
        Effect.sync(() =>
          accounts()
            .map((record) => record.account)
            .filter((account) => (account.archivedAt !== null) === (query.archived === "true"))
        ),
      overview: () =>
        Effect.sync(() =>
          accounts()
            .filter((record) => record.account.archivedAt === null)
            .map((record) =>
              new AccountOverview({
                account: record.account,
                followers: record.followers,
                followersWeekAgo: record.followersWeekAgo,
                lastCaptureAt: record.lastCaptureAt === null ? null : DateTime.makeUnsafe(record.lastCaptureAt),
                analyticsAt: record.analyticsAt === null ? null : DateTime.makeUnsafe(record.analyticsAt)
              })
            )
        ),
      get: ({ params }) => Effect.map(requireAccount(preview.world, params.id), (record) => record.account),
      // The brief's goal, started from the followers a week ago: the preview keeps no longer history.
      goal: ({ params }) =>
        Effect.map(requireAccount(preview.world, params.id), (record) => {
          const { goal } = briefOf(
            preview.world.memory.map(({ entry }) => entry).filter((entry) =>
              entry.status === "active" && entry.accountId === params.id
            )
          )
          if (goal === null) return null
          const startValue = record.followersWeekAgo
          return {
            goal: { ...goal, startValue },
            current: record.followers,
            ...progressOf(
              {
                followers: goal.followers,
                by: goal.by.epochMilliseconds,
                since: goal.since.epochMilliseconds,
                startValue
              },
              record.followers,
              Date.now()
            )
          }
        }),
      create: ({ payload }) =>
        Effect.gen(function*() {
          if (accounts().some((record) => record.account.handle.toLowerCase() === payload.handle.toLowerCase())) {
            return yield* new Conflict({ reason: "accountExists" })
          }
          preview.act(createAccount(JSON.stringify(payload)))
          return accounts().at(-1)!.account
        }),
      update: ({ params, payload }) =>
        Effect.gen(function*() {
          yield* requireAccount(preview.world, params.id)
          preview.act(updateAccount(params.id, JSON.stringify(payload)))
          return (yield* requireAccount(preview.world, params.id)).account
        }),
      archive: ({ params }) =>
        Effect.gen(function*() {
          yield* requireAccount(preview.world, params.id)
          preview.act(archiveAccount(params.id, true))
          return (yield* requireAccount(preview.world, params.id)).account
        }),
      restore: ({ params }) =>
        Effect.gen(function*() {
          yield* requireAccount(preview.world, params.id)
          preview.act(archiveAccount(params.id, false))
          return (yield* requireAccount(preview.world, params.id)).account
        }),
      delete: ({ params }) =>
        Effect.gen(function*() {
          yield* requireAccount(preview.world, params.id)
          preview.act(deleteAccount(params.id))
        })
    })
  })
)

const SettingsHandlers = HttpApiBuilder.group(
  TideApi,
  "settings",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handleAll({
      get: () => Effect.sync(() => preview.world.settings),
      update: ({ payload }) =>
        Effect.gen(function*() {
          // The server's own month cap for the models bounds the person's.
          if (payload.spend !== undefined && payload.spend.monthUsd > SERVER_MONTH_USD) {
            return yield* new InvalidRequest({ field: "spend.monthUsd", problem: "outOfRange" })
          }
          const notifications = payload.notifications
          preview.act(updateSettings(JSON.stringify({
            ...payload,
            ...(notifications === undefined ? {} : {
              notifications: { ...notifications, pausedUntil: notifications.pausedUntil?.epochMilliseconds ?? null }
            })
          })))
          return preview.world.settings
        })
    })
  })
)

const DevicesHandlers = HttpApiBuilder.group(
  TideApi,
  "devices",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview
    const find = (id: DeviceId) => {
      const device = preview.world.devices.find((each) => each.id === id && each.revokedAt === null)
      return device === undefined ? Effect.fail(new NotFound({ resource: "device", id })) : Effect.succeed(device)
    }
    const replace = (next: Device) =>
      preview.update((world) => {
        world.devices = world.devices.map((device) => device.id === next.id ? next : device)
      })

    return handlers.handleAll({
      list: () => Effect.sync(() => preview.world.devices.filter((device) => device.revokedAt === null)),
      me: () =>
        Effect.sync(() =>
          new DeviceIdentity({
            device: preview.world.devices[0]!,
            user: preview.world.user,
            accounts: preview.world.accounts.map((record) =>
              new DeviceAccount({
                id: record.account.id,
                handle: record.account.handle,
                xUserId: record.account.xUserId,
                verified: record.account.verifiedAt !== null
              })
            )
          })
        ),
      create: ({ payload }) =>
        Effect.gen(function*() {
          const world = preview.world
          if (world.devices.filter((device) => device.revokedAt === null).length >= 10) {
            return yield* new Conflict({ reason: "deviceLimit" })
          }
          const device = new Device({
            id: previewId("device", nextNumber(world)) as DeviceId,
            userId: world.user.id,
            name: payload.name,
            scopes: payload.scopes,
            createdAt: DateTime.makeUnsafe(Date.now()),
            lastUsedAt: null,
            revokedAt: null
          })
          preview.update((each) => {
            each.devices = [...each.devices, device]
          })
          return new NewDevice({ device, token: `tide_preview_${device.id}` })
        }),
      // A made-up code on the tab's clock, so its countdown runs from now; no extension ever uses it in preview.
      pairing: () =>
        Effect.sync(() =>
          new Pairing({
            code: pairingCodeFrom(crypto.getRandomValues(new Uint8Array(5))),
            expiresAt: DateTime.makeUnsafe(Date.now() + PAIRING_MINUTES * 60_000)
          })
        ),
      rename: ({ params, payload }) =>
        Effect.map(find(params.id), (device) => {
          const next = new Device({ ...device, name: payload.name })
          replace(next)
          return next
        }),
      revoke: ({ params }) =>
        Effect.map(find(params.id), (device) => {
          replace(new Device({ ...device, revokedAt: DateTime.makeUnsafe(Date.now()) }))
        })
    })
  })
)

// The extension's endpoints, which the web never calls: a code is never redeemed, and the overlay sees nothing.
const PairingHandlers = HttpApiBuilder.group(
  TideApi,
  "pairing",
  (handlers) =>
    handlers.handle("pair", ({ payload }) => Effect.fail(new NotFound({ resource: "pairing", id: payload.code })))
)

const OverlayHandlers = HttpApiBuilder.group(
  TideApi,
  "overlay",
  (handlers) =>
    handlers.handle("read", () => Effect.succeed(new OverlayAnswer({ accounts: [], posts: [], people: [] })))
)

const SecurityHandlers = HttpApiBuilder.group(
  TideApi,
  "security",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handle(
      "events",
      ({ query }) => Effect.sync(() => pageOf(securityLogOf(preview.world.cast, preview.world.now), query))
    )
  })
)

const TelegramHandlers = HttpApiBuilder.group(
  TideApi,
  "telegram",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handleAll({
      // A link opens the bot; in preview the chat counts as linked a few seconds later, as if you'd pressed Start.
      linkCode: () =>
        Effect.sync(() => {
          setTimeout(() => {
            preview.update((world) => {
              world.telegram = new TelegramLink({ name: "Maya", linkedAt: DateTime.makeUnsafe(Date.now()) })
            })
            preview.bounce()
          }, 4_000)
          return new TelegramLinkCode({
            url: "https://t.me/tide_preview_bot?start=preview",
            expiresAt: DateTime.makeUnsafe(Date.now() + 10 * 60_000)
          })
        }),
      link: () => Effect.sync(() => preview.world.telegram),
      unlink: () =>
        Effect.sync(() =>
          preview.update((world) => {
            world.telegram = null
          })
        ),
      test: () =>
        preview.world.telegram === null ?
          Effect.fail(new Conflict({ reason: "telegramNotLinked" })) :
          Effect.void
    })
  })
)

const McpHandlers = HttpApiBuilder.group(
  TideApi,
  "mcp",
  (handlers) =>
    handlers.handle("config", () =>
      Effect.sync(() => {
        const url = "https://mcp.example.com/mcp"
        return new McpConfig({
          url,
          config: {
            mcpServers: { workspace: { type: "http", url, headers: { Authorization: "Bearer <workspace MCP token>" } } }
          },
          scopes: { agent: ["read", "write"], readOnly: ["read"] }
        })
      }))
)

const IngestHandlers = HttpApiBuilder.group(
  TideApi,
  "ingest",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handle("upload", () =>
      Effect.sync(() =>
        new IngestReceipt({
          captureId: previewId("capture", nextNumber(preview.world)) as CaptureId,
          kept: 12,
          dropped: 1,
          refused: 0,
          duplicate: false
        })
      ))
  })
)

const MediaHandlers = HttpApiBuilder.group(
  TideApi,
  "media",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handle("link", ({ params }) =>
      Effect.gen(function*() {
        const url = preview.world.media.get(params.id)
        if (url === undefined) return yield* new NotFound({ resource: "media", id: params.id })
        return new MediaLink({ url, expiresAt: DateTime.makeUnsafe(Date.now() + HOUR) })
      }))
  })
)

export const SetupGroupsLive = Layer.mergeAll(
  MeHandlers,
  AccountsHandlers,
  SettingsHandlers,
  DevicesHandlers,
  PairingHandlers,
  OverlayHandlers,
  SecurityHandlers,
  TelegramHandlers,
  McpHandlers,
  IngestHandlers,
  MediaHandlers
)
