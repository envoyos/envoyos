/**
 * Allow only the public files embedded in the two identity documents.
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export const identityAssets = new Map<string, string>([
  ["/assets/envoyos.svg", "image/svg+xml"],
  ["/assets/icon-180.png", "image/png"],
  ["/assets/icon-192.png", "image/png"],
  ["/assets/icon-512.png", "image/png"],
  ["/assets/auth-og.png", "image/png"],
  ["/assets/share-og.png", "image/png"],
  ["/assets/auth.webmanifest", "application/manifest+json"],
  ["/assets/share.webmanifest", "application/manifest+json"]
])
