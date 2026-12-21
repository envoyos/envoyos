/**
 * The identity rules that the platform's session middleware reads from context.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Layer } from "effect"

import { BrowserSession } from "../../platform/http/BrowserSession.ts"
import { grantCookie } from "../storage/Access.ts"
import { verifiedSession } from "./BrowserSession.ts"

/**
 * Provides the browser session check and the share grant cookie to the session middleware.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const layer = Layer.succeed(BrowserSession, BrowserSession.of({ verify: verifiedSession, grantCookie }))
