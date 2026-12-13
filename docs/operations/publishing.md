# Publish a signed release

Maintainers use the [release workflow](../../.github/workflows/release.yml) to publish version tags. If you are installing someone else's release, [verify the first download](#verify-the-first-download).

The workflow runs CI and builds Linux images on AMD64 and ARM64. A signed manifest pins the multi-platform digests for the server, web and recovery images. It also records the installer hash, app catalog and ordered migration checksums.

## Configure the publisher once

1. Use a public GitHub repository with Linux x64 and ARM64 runners. Allow Actions to publish packages and release assets. Protect version tags and restrict the `release` environment to approved maintainers.
2. Generate a dedicated signing key on a trusted machine. Store the private PEM as the environment secret `RELEASE_SIGNING_KEY`. Keep an offline copy. Distribute the public PEM through a trusted channel independent of the downloads.

```sh
umask 077
openssl genpkey -algorithm Ed25519 -out publisher.key
openssl pkey -in publisher.key -pubout -out publisher.pem
```

3. Keep the `channels` prerelease writable. The workflow replaces its signed feed assets. If the project requires immutable releases, use a separate writable feed host before enabling the workflow. Never move a published version tag or replace a versioned archive.

## Cut a version

Tag a reviewed commit with `v0.0.1-beta.1` for beta or `v0.0.1` for stable. Publish one tag at a time. Each channel must move forward. Beta must also be newer than stable. Append migrations without changing published SQL files or folder names.

After the first image build, make all three GHCR packages readable by the intended hosts. Verify pulls from an independent machine. Approve the release job after reviewing the revision. The job publishes the versioned assets first, then updates `https://github.com/OWNER/REPOSITORY/releases/download/channels/stable.json` or `beta.json`. If only the feed upload fails, verify the signed JSON from that version and upload that same file to `channels`. Do not rebuild the version.

## Verify the first download

Use Node.js 26.15 or later. In a new directory, place the trusted `publisher.pem` and download `stable.json` and `personal-os.tar.gz` from the selected version's release. Set `VERSION` to its exact version without the leading `v`. For beta, change both the file name and the expected channel.

```sh
set -eu
node --input-type=module - "${VERSION:?set the expected version}" <<'JS'
import { readFileSync } from "node:fs"
import { createHash, createPublicKey, verify } from "node:crypto"

const key = createPublicKey(readFileSync("publisher.pem"))
const { payload, signature } = JSON.parse(readFileSync("stable.json", "utf8"))
const bytes = Buffer.from(payload, "base64")
if (key.asymmetricKeyType !== "ed25519" || !verify(null, bytes, key, Buffer.from(signature, "base64"))) {
  throw new Error("Invalid signature")
}
const release = JSON.parse(bytes.toString())
const digest = createHash("sha256").update(readFileSync("personal-os.tar.gz")).digest("hex")
if (release.version !== process.argv[2] || release.channel !== "stable" || release.installer.sha256 !== digest) {
  throw new Error("Unexpected release or archive")
}
JS
tar -xzf personal-os.tar.gz
node scripts/dist/osctl.mjs --help
```

Follow [setup](../../SKILLS.md) in a separate, empty installation directory. The feed base ends at `/channels`. Keep the trusted public key when updating. A new key requires a separately authenticated handoff to every owner.
