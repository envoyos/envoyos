/**
 * The contract the Share page calls, as the share host serves it: redemption and access under `/identity`, and the
 * storage transfers under `/storage`. Each group is one network area of the panel.
 * @stability unstable
 * @since 0.0.1
 */
import { identityShare } from "@envoyos/api/IdentityShare"
import { shareStorage } from "@envoyos/api/Storage"
import * as Network from "@envoyos/preview/Network"
import * as HttpApi from "effect/http-api/HttpApi"

/**
 * The share host's API.
 * @stability unstable
 * @category api
 * @since 0.0.1
 */
export const ShareApi = HttpApi.make("share").add(identityShare).add(shareStorage.prefix("/storage"))

/**
 * The panel's network areas.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const areas = Network.areas(ShareApi, {
  identityShare: "Opening and access checks",
  shareStorage: "Files and uploads"
})
