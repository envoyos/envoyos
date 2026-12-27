/**
 * The setup endpoints Home calls after the owner signed in for the first time, and Console for the steps that are left.
 *
 * A screen reads `state`, runs any steps in any order, calls `apply` once for the staged ones and polls `state` until
 * `apply.phase` is no longer `running`. After that the Telegram bot runs and can be linked.
 *
 * A refused value answers `Invalid`. `field` names the input to mark and `detail` is a sentence for the owner that
 * names a missing permission. A provider that does not answer gives `Unavailable` with a `detail`.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as AI from "@envoyos/protocol/ai/QuickStart"
import * as Setup from "@envoyos/protocol/Setup"
import { Budget, Malformed, Reauthorize } from "@envoyos/sdk/Errors"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors as error, Uuid } from "./Contract.ts"
import { HomeOrigin, OwnerSession } from "./Security.ts"

/**
 * Setup steps for the owner session.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const setup = HttpApiGroup.make("setup").add(
  HttpApiEndpoint.get("state", "/system/setup", { error, success: Setup.SetupState }).annotate(
    OpenApi.Summary,
    "Read the state of every setup step"
  ),
  HttpApiEndpoint.post("skip", "/system/setup/skip", {
    payload: Setup.SkipStep,
    error,
    success: Setup.SetupState
  }).annotate(OpenApi.Summary, "Skip a setup step or take the skip back"),
  HttpApiEndpoint.post("open", "/system/setup/open", {
    payload: Schema.Struct({ open: Schema.Boolean }),
    error,
    success: Setup.SetupState
  }).annotate(OpenApi.Summary, "Keep Home on the setup, or leave it"),
  HttpApiEndpoint.post("dismiss", "/system/setup/dismiss", {
    payload: Schema.Struct({ dismissed: Schema.Boolean }),
    error,
    success: Setup.SetupState
  }).annotate(OpenApi.Summary, "Put away the reminder of open setup steps or bring it back"),
  HttpApiEndpoint.post("cloudflare", "/system/setup/cloudflare", {
    payload: Setup.ConnectCloudflare,
    error,
    success: Setup.CloudflareResult
  }).annotate(OpenApi.Summary, "Prepare and stage file and backup buckets from one Cloudflare token"),
  HttpApiEndpoint.post("axiom", "/system/setup/axiom", {
    payload: Setup.ConnectAxiom,
    error,
    success: Setup.AxiomResult
  }).annotate(OpenApi.Summary, "Prepare and stage Axiom datasets from one token"),
  HttpApiEndpoint.post("stage", "/system/setup/providers", {
    payload: Setup.StageProvider,
    error,
    success: Setup.SetupState
  }).annotate(OpenApi.Summary, "Test and stage values entered by hand"),
  HttpApiEndpoint.post("apply", "/system/setup/apply", {
    payload: Setup.ApplySetup,
    error,
    success: Schema.Struct({ id: Uuid })
  }).annotate(OpenApi.Summary, "Save the staged steps with one server restart"),
  HttpApiEndpoint.post("ai", "/system/setup/ai", {
    payload: AI.QuickStart,
    error: [...error, Budget, Malformed, Reauthorize],
    success: AI.QuickStartResult
  }).annotate(OpenApi.Summary, "Set up AI for every app from one provider"),
  HttpApiEndpoint.get("telegram", "/system/setup/telegram", { error, success: Setup.TelegramState }).annotate(
    OpenApi.Summary,
    "Read whether the owner's Telegram chat is linked"
  ),
  HttpApiEndpoint.post("telegramLink", "/system/setup/telegram/link", { error, success: Setup.TelegramLink }).annotate(
    OpenApi.Summary,
    "Create the link that connects the owner's Telegram chat"
  ),
  HttpApiEndpoint.post("telegramTest", "/system/setup/telegram/test", {
    error,
    success: Schema.Struct({ sent: Schema.Literal(true) })
  }).annotate(OpenApi.Summary, "Send one test message to the linked Telegram chat"),
  HttpApiEndpoint.get("apps", "/system/setup/apps", { error, success: Schema.Array(Setup.SetupApp) }).annotate(
    OpenApi.Summary,
    "List the installed apps and those the owner can add"
  ),
  HttpApiEndpoint.post("install", "/system/setup/apps", {
    payload: Setup.InstallApp,
    error,
    success: Schema.Struct({ id: Uuid })
  }).annotate(OpenApi.Summary, "Install one catalog app in one step")
).middleware(OwnerSession).annotate(HomeOrigin, true).annotate(
  OpenApi.Description,
  "Send the __Host-system session cookie, and x-csrf on POST."
)
