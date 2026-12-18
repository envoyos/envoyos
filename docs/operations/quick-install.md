# Install a workspace on Linux

Use a signed release that includes the server options in `install.sh --help`. Older releases only install the CLI. Pick a permanent domain before you create a passkey. The examples use `example.org` and a release tag in `TAG`.

The Linux installer protects setup with a one-use secret. Keep the terminal and setup link private. The installer creates the database passwords, signing keys and configuration files. You choose your own username and password in Home.

## Choose the host

| Host                                     | How to run it                                                                                                                                                     |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dedicated Linux VPS, mini PC or VM       | Use managed HTTPS. Point DNS at the host and allow inbound TCP 80 and 443.                                                                                        |
| Linux server with an existing proxy      | Add `--external-proxy`. Keep your current proxy and route the hostnames to the private edge.                                                                      |
| Home behind carrier NAT or a private LAN | Use an existing HTTPS tunnel or private proxy with trusted certificates and working DNS. A private address alone cannot obtain the public certificates used here. |
| macOS or Windows PC                      | Run the server in a Linux VM. For a checkout with hot reload use [local development](../development/local-apps.md). The standalone CLI runs on macOS too.         |
| Dokploy project                          | Use the [signed Dokploy template](dokploy.md). Keep Dokploy in charge of HTTPS.                                                                                   |

Use AMD64 or ARM64 Linux with a local Docker Engine at `/var/run/docker.sock`, Compose 2.30 or newer, curl, tar, OpenSSL 3 and standard Linux tools including getent. The agent has administrative access through the Docker socket. Use a trusted host. The installer warns below 2 CPUs, 2 GB of memory, or 10 GiB free on the destination filesystem. These are planning hints. Allow additional space on Docker's filesystem for images, data, update copies and [backups](installation.md#automatic-backups).

## Try it without a domain

Use `sh install.sh --local --check`, then `sh install.sh --local` on Linux. This binds HTTPS to `127.0.0.1:443`. It uses `workspace.localhost` and its subdomains. Leave port 443 and the edge port free. Public DNS, inbound ports, app hostnames and passkeys are unnecessary. Open [Console Settings](domains.md) to connect a permanent domain for apps and passkeys.

Trust only the exported public `workspace.crt` in a dedicated browser profile. This is a certificate authority. Remove it when finished. For a remote machine, copy the certificate over SSH, check its SHA-256 fingerprint against the installer output and keep a tunnel open from the browser machine. For example, run `ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:443:127.0.0.1:443 user@server` with permission to bind local port 443. Never copy the CA private key or bypass a certificate warning. Open the private link in the trusted profile.

## Prepare DNS for a permanent installation

Point the domain and `api`, `console`, `share` and `mcp` subdomains at the host. Use `--home-subdomain` for `home.example.org` instead of the apex. Set AAAA records only if IPv6 reaches the same host. For a home server, forward TCP 80 and 443 to its stable LAN address and check that the host can reach the same HTTPS addresses. No database or Docker ports need public access.

## Install

Use a private account with Docker access. [Verify the first download](publishing.md#verify-the-first-download) with an independently trusted key, then run `sh install.sh --domain example.org`. If you trust GitHub to deliver the script and embedded key, the equivalent short path is below. Set `TAG` to the published tag, including the leading v. The CLI verifies the signed checksums and its executable. Deployment follows the signed channel for that CLI.

```sh
url="https://github.com/envoyos/envoyos/releases/download/${TAG:?Set TAG to a published release}/install.sh"
curl -fsSL "$url" | sh -s -- --domain example.org --check
curl -fsSL "$url" | sh -s -- --domain example.org
```

On a fresh Ubuntu 22.04/24.04 or Debian 12/13 systemd host, run as root and add `--install-docker` to both commands if Docker is missing. This adds the [Docker apt repository](https://docs.docker.com/engine/install/ubuntu/), installs Engine, CLI, containerd, Buildx and Compose and enables Docker at boot. It refuses conflicting packages or existing Docker state. Install Docker yourself on other distributions.

- `--check` checks DNS resolution, listening TCP ports, system resources, destination and Docker prerequisites without writing files. It cannot prove external routing, certificate issuance or backup capacity.
- `--dir /srv/envoyos` chooses a new directory under an existing writable parent. The default is `$HOME/envoyos`. An existing path stops installation.
- `--external-proxy --port 8181` keeps public ports untouched. Forward all configured names to `127.0.0.1:8181` on the host. Preserve Host and streaming. The default loopback port is 8080.
- `--https-apps tide,notes` adds explicit names to managed HTTPS. Set their DNS first. This only configures certificates and routing. [Install apps](applications.md) separately. Later edit `OS_HTTPS_APPS` in `.env` and run `envoyos config apply`. Managed HTTPS uses a pinned Caddy container with a persistent certificate volume. Choose external HTTPS at install time if you need wildcard certificates.
- `--valkey` adds the private cache. Local encrypted database archives are enabled by default. Configure external storage, AI and notifications in Console as needed.

## Finish in the browser

On managed HTTPS, open the private link printed in your terminal. It expires in 15 minutes. Home reads the secret from the URL fragment and removes it from the address bar. Avoid pasting the link into chat, tickets or shared browser history. If you redirected the output, use an external proxy or need another link, run the commands below. Paste the new secret into Home at `/auth?setup`. This invalidates the previous secret.

Choose your public workspace name, optional logo, username and a password of at least 12 characters. Save all eight recovery codes offline before continuing to Console. To add a passkey later, open **More options → Manage owner access** at `/auth` on the permanent domain and verify your password.

Run host commands in the installation directory with the same account. The CLI lives in `$HOME/.local/bin`.

```sh
export PATH="$HOME/.local/bin:$PATH"
cd "$HOME/envoyos"
envoyos setup
# Only if you need a new setup secret, in a private terminal
envoyos bootstrap
```

If certificates are still pending, check DNS and ports and retry `envoyos setup` before requesting a new secret. This verifies routing without extending enrollment.

After setup, download and verify the kit in Console → Backups. Keep the encrypted kit and passphrase separately off-host and review the [backup and restore checks](setup.md). If installation stops, preserve the directory. Inspect `envoyos config validate` and the Compose logs. If `state.json` exists use `envoyos doctor` or `envoyos start`. Review partial containers and volumes before retrying an interrupted initial deployment. Never delete another project's resources to free a port.
