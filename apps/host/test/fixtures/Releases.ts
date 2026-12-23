/**
 * A platform release pinned to placeholder image digests, with a fresh publisher key pair to sign it.
 */
import { generateKeyPairSync } from "node:crypto"

import type { Release } from "../../src/Manifest.ts"

export const signedRelease = () => {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519", {
    privateKeyEncoding: { format: "pem", type: "pkcs8" },
    publicKeyEncoding: { format: "pem", type: "spki" }
  })
  const digest = "a".repeat(64)
  const release: Release = {
    format: 1,
    issued: 1_797_000_000_000,
    version: "1.0.0",
    revision: "a".repeat(40),
    channel: "stable",
    images: {
      server: "ghcr.io/example/os/server@sha256:" + digest,
      web: "ghcr.io/example/os/web@sha256:" + digest,
      maintenance: "ghcr.io/example/os/maintenance@sha256:" + digest,
      agent: "ghcr.io/example/os/agent@sha256:" + digest,
      collector: "ghcr.io/example/os/collector@sha256:" + digest,
      caddy: "caddy:2.11.9-alpine@sha256:" + digest,
      cloudflared: "cloudflare/cloudflared@sha256:" + digest,
      valkey: "valkey/valkey:9.2.2-alpine@sha256:" + digest
    },
    installer: { url: "https://example.org/os.tar.gz", sha256: digest },
    migrations: ["20261213161830_baseline:" + digest]
  }

  return { privateKey, publicKey, release, digest }
}
