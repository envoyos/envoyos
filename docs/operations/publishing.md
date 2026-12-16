# Publish EnvoyOS

A changeset records release intent. A version PR updates every workspace manifest, the lockfile, changelogs and `release.json` together. Only SDK, Runtime, Testing, React and UI publish to npm. Merging that PR to main starts [Release](../../.github/workflows/release.yml). Protect the release environment before merging.

A live release builds server, web, recovery, maintenance, agent and collector images. Both native runners test a new Compose installation and a local restore before the platform indexes are promoted. The signed checksums cover `dokploy.yaml`. Its images are pinned by digest. A new single beta baseline requires a fresh installation. Existing hosts refuse upgrades with divergent migration histories.

## One-time setup

1. Enable GitHub Actions, allow Actions to create pull requests and allow the workflow to write releases and packages. It uses the built-in GitHub token. Check that Linux x64 and ARM64 runners are available.
2. Under **Settings → Environments**, create `release`. Restrict deployments to main and leave required reviewers empty. Merging the version PR or dispatching a live release authorizes publication. Dry runs use `preview` and need no private key.
3. On a trusted machine outside the checkout, generate one Ed25519 key pair with OpenSSL 3. Sign in to GitHub CLI as a repository administrator.

```sh
umask 077
mkdir -m 700 "$HOME/envoyos-publisher"
cd "$HOME/envoyos-publisher"
openssl genpkey -algorithm ED25519 -out publisher.key
openssl pkey -in publisher.key -pubout -out publisher.pem
openssl dgst -sha256 publisher.pem
repo=envoyos/envoyos
gh variable set RELEASE_PUBLIC_KEY --repo "$repo" < publisher.pem
gh secret set RELEASE_SIGNING_KEY --repo "$repo" --env release < publisher.key
```

Back up the private key offline. Distribute the public PEM or its fingerprint separately from GitHub. Keep this pair across releases. Hosts pin the key and CI checks previous manifests with it. Replacing it requires a trust migration.

### Before the first stable release

Use the existing `envoy1084/homebrew-tap`, or set the `HOMEBREW_TAP` repository variable to another owner/repository with a main branch. Allow the publishing account to update `Formula/envoyos.rb` directly. Generate a fine-grained token scoped to that repository alone with **Contents → Read and write**. Choose an expiration and renew the token before it expires. Paste it into the hidden prompt.

```sh
gh secret set HOMEBREW_TAP_TOKEN --repo envoyos/envoyos --env release
```

Beta and RC skip the tap.

## Reserve the npm names once

Sign in with an account allowed to create public packages in the `@envoyos` organization. From the repository root with Bash, jq and npm, inspect the dry run before reserving the names.

```sh
npm login --registry=https://registry.npmjs.org
npm whoami
npm org ls envoyos
bash scripts/distribution/Bootstrap.sh
bash scripts/distribution/Bootstrap.sh --publish
```

The last command publishes five public `0.0.0` reservations under `bootstrap`. Each contains a manifest, README and license. No implementation ships. A retry skips matching reservations and stops on conflicting names. The CLI stays private.

In each package’s **Settings → Trusted Publishing**, add GitHub Actions. Use organization **envoyos**, repository **envoyos**, workflow **release.yml** and environment **release**. Enable direct publish and dist-tag management. Use these settings for `@envoyos/sdk`, `@envoyos/runtime`, `@envoyos/testing`, `@envoyos/react` and `@envoyos/ui`. Review the [npm trusted publishing requirements](https://docs.npmjs.com/trusted-publishers/). CI uses OIDC and provenance without an npm token. The manual reservations have no CI provenance.

## Enable automation

Leave `RELEASE_ENABLED` unset during setup. The version workflow needs permission to open a PR. Allow GitHub Actions to create PRs at both organization and repository level. Keep default token permissions read-only.

When ready, set the Actions repository variable `RELEASE_ENABLED` to `true` and dispatch **Version packages** on main. Approve CI on the generated PR if GitHub requests it. Merging a change to `release.json` starts the release workflow. Review each protected job before approving it.

## Publish a version

1. Run `pnpm exec changeset`. For a host or CLI change choose `@envoyos/cli`. For a library change choose the affected library. Use minor for breaking changes before 1.0 and patch for compatible fixes. Commit the new file under `.changeset/` with the change.
2. Merge to main. Review the generated version PR. The CLI and the five public libraries move together. Dependent private apps can receive separate internal bumps. The CLI version identifies the platform. CI checks all six versions against the record.
3. The initial beta starts at `0.1.0-beta.0`. To switch to RC, run `pnpm exec changeset pre exit`, then `pnpm exec changeset pre enter rc` and include a fresh changeset. For stable, run `pnpm exec changeset pre exit` and review the accumulated notes under `.changeset/pre/`. Commit the mode changes and let CI generate versions. The prerelease counter can continue across channels.
4. For a rehearsal, dispatch `gh workflow run release.yml --repo envoyos/envoyos --ref main -f dry_run=true` with a generated release record and public key on main. This builds all four binaries and tests the installer with a disposable key. A live run continues automatically after checks pass.
5. Use `sh scripts/test/ReleaseTrain.sh` for a local fixture run. It needs Git, jq, npm and the pinned workspace tools. It never publishes. Run `bash scripts/test/Npm.sh` for simulated registry failures. Run `pnpm test:consumer --output research/scratchpad/packages` to build and install the real tarballs in Docker.

CI tests the five archives against three starter applications and signs their integrity list. The Changesets publish action runs `changeset publish --from-pack-dir` on those same archives with provenance under `beta`, `rc` or `latest`. It relies on npm’s publish response. Registry reads never gate the images, GitHub release or signed channel feed. If a later package fails, earlier packages may already have their channel tag.

After npm serves the packages, run the read-only [Release smoke](../../.github/workflows/release-smoke.yml) workflow on main. It checks the signed digests, downloaded archives and provenance for an exact version. It can be run again independently.

```sh
gh workflow run release-smoke.yml --repo envoyos/envoyos --ref main -f version=0.1.0-beta.0
```

If npm accepted part of a release before GitHub created the tag, dispatch Release on main with `dry_run=false`. In `npm_accepted`, paste only the space-separated `sha512-…` values from `npm-integrity.txt` for packages listed as successfully published by Changesets. CI requires identical archives and sets their channel tags instead of republishing them. Leave this field empty for normal releases. If only promotion failed, rerun that job on the original run.

Each release includes Linux and macOS binaries for AMD64 and ARM64, a signed checksum list, an installer, a Homebrew formula, deployment files, a channel manifest, the public key and a changelog. Only stable updates GitHub Latest and the tap. The separate `channels` prerelease must allow asset replacement. Hosts fetch the selected `beta.json`, `rc.json` or `stable.json` there.

On the first release, make all three packages under `ghcr.io/envoyos/envoyos/` public in GitHub Packages. Check anonymous pulls of `server`, `web` and `recovery` using the version without the leading v. The signed manifest pins image digests.

If the discovery update fails after publishing, rerun the failed promotion job for the same commit. It verifies the tag, manifest, revision, signed checksum list and formula before updating the channel or tap. A newer release blocks replay. Inspect a partial draft before retrying. Do not allocate another version to repair an incomplete upload.

## Verify the first download

Obtain `publisher.pem` independently and compare its SHA-256 fingerprint. In a fresh directory with that public file, run the following after publication. Use OpenSSL 3, curl, tar and shasum.

```sh
set -eu
tag=v0.1.0-beta.1
url="https://github.com/envoyos/envoyos/releases/download/$tag"
for file in checksums.txt checksums.sig install.sh; do
  curl -fsSL "$url/$file" -o "$file"
done
openssl pkeyutl -verify -pubin -inkey publisher.pem -rawin -in checksums.txt -sigfile checksums.sig
test "$(head -1 checksums.txt)" = "# envoyos ${tag#v}"
grep '  install.sh$' checksums.txt | shasum -a 256 -c -
sh install.sh
export PATH="$HOME/.local/bin:$PATH"
envoyos --version
```

The installer verifies the archive for your platform. For a manual download, verify the matching archive line instead and extract the executable. Continue with [first install](installation.md#first-install).
