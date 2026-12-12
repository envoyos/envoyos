const local = location.hostname === "localhost"
const domain = location.host.replace(/^tide\./, "")

export const apiOrigin = local ? location.origin : "https://api." + domain
export const accountUrl = local ? "http://localhost:4002/" : "https://auth." + domain + "/"
export const loginUrl = local ? "/?preview" : apiOrigin + "/tide/login"
