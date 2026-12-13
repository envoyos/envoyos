const local = location.hostname === "localhost"
const domain = location.host.replace(/^tide\./, "")

export const apiOrigin = local ? location.origin : "https://api." + domain
export const accountUrl = local ? "http://localhost:4002/" : "https://auth." + domain + "/"
/**
 * Open the model editor on the same envoyos installation.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const modelsUrl = local ? "http://localhost:4004/models?preview" : "https://console." + domain + "/models"

export const loginUrl = local ? "/?preview" : apiOrigin + "/tide/login"
