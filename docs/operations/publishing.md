# Publish Personal OS

Run [Release](../../.github/workflows/release.yml) from main. You choose a base version and channel. CI runs the checks, builds the CLI and publishes on request. A push to main only runs CI.

## One-time setup

1. Enable GitHub Actions and allow the workflow to write releases and packages. It uses the built-in GitHub token. Check that Linux x64 and ARM64 runners are available.
2. Under **Settings → Environments**, create `release`. Restrict deployments to main and configure a reviewer who can approve your runs. Dry runs use `preview` and need no private key.
3. On a trusted machine outside the checkout, generate one Ed25519 key pair with OpenSSL 3. Sign in to GitHub CLI as a repository administrator.

```sh
umask 077
mkdir -m 700 "$HOME/personal-os-publisher"
cd "$HOME/personal-os-publisher"
openssl genpkey -algorithm ED25519 -out publisher.key
openssl pkey -in publisher.key -pubout -out publisher.pem
openssl dgst -sha256 publisher.pem
repo=envoy1084/personal-os
gh variable set RELEASE_PUBLIC_KEY --repo "$repo" < publisher.pem
gh secret set RELEASE_SIGNING_KEY --repo "$repo" --env release < publisher.key
```

Back up the private key offline. Distribute the public PEM or its fingerprint separately from GitHub. Keep this pair across releases. Hosts pin the key and CI checks previous manifests with it. Replacing it requires a trust migration.

### Before the first stable release

Create a public `envoy1084/homebrew-tap` repository with a README on main. Allow the publishing account to update `Formula/personal-os.rb` directly. Generate a fine-grained token scoped to that repository alone with **Contents → Read and write**. Choose an expiration and renew the token before it expires. Paste it into the hidden prompt.

```sh
gh secret set HOMEBREW_TAP_TOKEN --repo envoy1084/personal-os --env release
```

Beta and RC skip the tap. No npm credentials are required.

## Publish a version

Add [release notes](../../CHANGELOG.md) in a new `.changes/*.md` file. Land the notes and code on main together. Keep old files and tags. CI compares names against the last stable tag and checks that published migrations remain unchanged.

```sh
gh workflow run release.yml --repo envoy1084/personal-os --ref main \
  -f base_version=0.0.1 -f channel=beta -f dry_run=true
```

Review the run summary, commit and proposed version. Dry runs compile all four CLI archives and test installation with a disposable key. They skip registry uploads, production signatures, GitHub publication and tap writes. To publish, repeat the command with `-f dry_run=false` and approve the release job. Check the commit again if main changed. Never create a tag by hand.

| Base  | Channel | Next GitHub tag                   |
| ----- | ------- | --------------------------------- |
| 0.0.1 | beta    | v0.0.1-beta.1, then v0.0.1-beta.2 |
| 0.0.1 | rc      | v0.0.1-rc.1, then v0.0.1-rc.2     |
| 0.0.1 | stable  | v0.0.1                            |

Every release must advance the most recent version. After RC, continue with RC or stable for that base. After stable, choose a higher base. Commit messages never determine the version.

Each release includes Linux and macOS binaries for AMD64 and ARM64, a signed checksum list, an installer, a Homebrew formula, deployment files, a channel manifest, the public key and a changelog. Only stable updates GitHub Latest and the tap. The separate `channels` prerelease must allow asset replacement. Hosts fetch the selected `beta.json`, `rc.json` or `stable.json` there.

On the first release, make all three packages under `ghcr.io/envoy1084/personal-os/` public in GitHub Packages. Check anonymous pulls of `server`, `web` and `recovery` using the version without the leading v. The signed manifest pins image digests.

If publication stops after creating the version tag, inspect the release before retrying. Restore a missing channel asset from the verified versioned release with `gh release upload channels beta.json --clobber` for beta, substituting the correct channel. If the channels release is missing, create it as a prerelease with that asset. For a failed tap update, copy the stable release formula into the tap. A new dispatch computes a new version or rejects a duplicate stable tag.

## Verify the first download

Obtain `publisher.pem` independently and compare its SHA-256 fingerprint. In a fresh directory with that public file, run the following after publication. Use OpenSSL 3, curl, tar and shasum.

```sh
set -eu
tag=v0.0.1-beta.1
url="https://github.com/envoy1084/personal-os/releases/download/$tag"
for file in checksums.txt checksums.sig install.sh; do
  curl -fsSL "$url/$file" -o "$file"
done
openssl pkeyutl -verify -pubin -inkey publisher.pem -rawin -in checksums.txt -sigfile checksums.sig
test "$(head -1 checksums.txt)" = "# personal-os ${tag#v}"
grep '  install.sh$' checksums.txt | shasum -a 256 -c -
sh install.sh
export PATH="$HOME/.local/bin:$PATH"
personal-os --version
```

The installer verifies the archive for your platform. For a manual download, verify the matching archive line instead and extract the executable. Continue with [first install](installation.md#first-install).
