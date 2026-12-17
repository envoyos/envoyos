# Connect a workspace domain

Use **Console → Settings → Workspace domain** after [initial setup](setup.md). Sign in again as the owner. Check that your username and password work and keep your recovery codes offline. Finish pending app deployments and restores first. The agent pauses other host changes during a move.

Leave the installer's original domain settings in place. Console stores the active address separately. Use the server, agent, web image and Compose recipe from the same release.

## Prepare the addresses

Enter the base domain without a scheme or path. Choose the root or `home` for Home. Console shows the records for Home, API, Console, Share, MCP and each managed app. For example, changing to `home.example.org` puts Tide at `tide.example.org`. Add the displayed Google OAuth callback to your Google client before switching.

Choose a connection.

- **Managed HTTPS** on a portable install requests certificates for explicit public names. Forward TCP 80 and 443. When starting from a private install, supply the IPv4 address assigned to the server if it differs from the public address. The original loopback listener stays private.
- **Existing proxy** works with Dokploy, an external reverse proxy or private DNS. Send each hostname to the installation's edge on port 8080. Preserve the Host header. Both the agent and your browser must trust the certificate and reach the same installation.
- **Cloudflare Tunnel** uses an existing remotely managed tunnel. In Cloudflare, route each public hostname to `http://edge:8080` and preserve the Host header. Enter `<tunnel-uuid>.cfargotunnel.com` and the connector token in Console. The agent starts a connector with a private token volume. Keep the token available for disaster recovery.

Use explicit DNS records by default. Choose wildcard routing only if you control all matching subdomains and your provider covers them with HTTPS. The root needs separate coverage. If your DNS provider cannot set a CNAME at the root, use `home` or an IP address.

## Verify and switch

1. Review the names. Add records manually or supply a Cloudflare zone ID and a DNS Edit token limited to that zone. Review and approve the exact changes before the agent writes them. Resolve competing record types manually. Changes within the same base domain use manual DNS.
2. Start verification. Leave the old records and proxy routes intact. The agent checks DNS, trusted HTTPS and a fresh challenge under `/.well-known/envoyos/` on each host. Allow that path without redirects. Check stale A and AAAA records, split DNS, port forwarding and certificate issuance if a check fails. Use **Check again** after correcting a problem.
3. **Open new Home** and enter your owner credentials. The link works once and expires within five minutes. Recheck addresses to get a fresh link. Approve the switch on the proposed Console. The server and running apps restart, so expect a short interruption.
4. Sign in again on the new Home. Open **Settings** if Console does not take you there automatically. Check the new address and select **Confirm new address** within 15 minutes.

Before the switch, you can resume verification in Settings for 24 hours. **Cancel and restore** returns to the previous addresses. If the agent loses power mid-switch, detects a failed startup or misses the confirmation deadline, it restores the previous routes when it runs again. Leave the agent running. If you lose access, wait for rollback and reopen the old address.

On rollback, the agent reverses approved Cloudflare edits only on records that still match the operation. Check any cleanup warning. Remove unused manual records and external routes yourself.

## After confirmation

Save a fresh encrypted recovery kit. Register a passkey on the new Home. Confirmation retires old passkeys, older sessions, device access, workspace grants and invitations. Reconnect devices and invite guests again. Update webhooks, OAuth callbacks, MCP clients and bookmarks before removing old DNS and proxy routes.

The agent checks active HTTPS routes again every 12 hours. A warning in Settings means you should check DNS, forwarding and certificate renewal. An external proxy or tunnel provider remains responsible for its certificates.
