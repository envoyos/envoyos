import { installation } from "@envoyos/react/Branding"

export const brand = installation?.apps.tide
export const appName = brand?.name === "Tide" ? "tide" : brand?.name ?? "tide"
