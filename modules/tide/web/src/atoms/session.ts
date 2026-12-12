import { liveReactivityKey, sessionReactivityKey, TideApiClient } from "../lib/api/client.ts"

/** Who is signed in; fails with `Unauthenticated` when nobody is (signed out, expired, or signed out elsewhere). */
export const currentUserAtom = TideApiClient.query("session", "current", {
  reactivityKeys: [sessionReactivityKey, liveReactivityKey]
})

export const profilePhotoAtom = TideApiClient.query("me", "photo", { reactivityKeys: [sessionReactivityKey] })
