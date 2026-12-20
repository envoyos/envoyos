/**
 * Typed browser client for the fixture products.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { credentials } from "@envoyos/sdk/Client"
import * as Effect from "effect/Effect"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiClient from "effect/http-api/HttpApiClient"

import { exampleGroup } from "./Contract.ts"

const examples = HttpApi.make("workspace").add(exampleGroup("fixture"))

/**
 * Fixture browser entry point. Use an absolute base URL ending in the application ID or its same-origin proxy prefix.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeClient = (baseUrl: string | URL) =>
  HttpApiClient.make(examples, { baseUrl, transformClient: credentials }).pipe(Effect.map(({ fixture }) => fixture))
