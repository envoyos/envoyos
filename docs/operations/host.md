# Prepare a private Linux host

Use this guide for a manual deployment with systemd, a local Docker daemon and SSD storage. For a signed installation, use [envoyos](installation.md).

Rehearse on a disposable machine first. The host service starts PostgreSQL 19, prepares `workspace` and `engine` and verifies both logins. Use a dedicated cluster because provisioning restricts public access to default databases and schemas. Complete a [recovery drill](recovery.md#rehearse-on-another-machine) before loading production records.

## Establish access

1. Confirm that the provider console works independently of SSH. Keep a session open while you set up private access.
2. Install [Docker Engine and the Compose plugin](https://docs.docker.com/engine/install/debian/) from the stable channel. Enable Docker at boot. Verify `/usr/bin/docker compose version` and `docker info` as root. Check that the Docker endpoint belongs to this machine.
3. Install [Tailscale](https://tailscale.com/kb/1017/install) and enroll the host with `tailscale up`. Limit administrative access to the owner. Verify key-based SSH over the private address from a second terminal. Test the provider console again before restricting public ingress. Keep the database and Docker API private.
4. Install [age](https://github.com/FiloSottile/age/releases) and [SOPS](https://github.com/getsops/sops/releases) from their stable releases. Verify checksums. The unit expects SOPS at `/usr/local/bin/sops`. Record versions with the deployment.

Inventory the machine before starting. Record the architecture, CPU, available RAM, SSD capacity and expected log retention. Account for telemetry and temporary restore space separately.

```sh
uname -m
nproc
free -h
lsblk -o NAME,SIZE,ROTA,TYPE
df -h /var/lib/docker
```

## Prepare encrypted configuration

On an offline recovery device, create an age key with `age-keygen -o recovery.age`. Back up the key separately. Transfer only the public recipient to the VPS.

In a root Bash session, set `RECOVERY_RECIPIENT` to that public recipient. The host and recovery device can each decrypt the resulting files. On an existing installation, keep the original host key and credentials. The loop adds missing secrets only.

```bash
set -euo pipefail
umask 077
install -d -m 700 /etc/envoyos
cd /etc/envoyos
if [ ! -e host.age ]; then age-keygen -o host.age; fi
host_recipient=$(age-keygen -y host.age)
for secret in postgres runtime migrator engine; do
  if [ -e "$secret.sops.json" ]; then continue; fi
  openssl rand -hex 32 | sops encrypt --age "$host_recipient,${RECOVERY_RECIPIENT:?}" \
    --input-type binary --output-type json /dev/stdin > "$secret.sops.json.new"
  mv "$secret.sops.json.new" "$secret.sops.json"
done
if [ ! -e vault.sops.json ]; then
  printf '{"current":"k1","keys":{"k1":"%s"}}' "$(openssl rand -hex 32)" |
    sops encrypt --age "$host_recipient,${RECOVERY_RECIPIENT:?}" \
      --input-type binary --output-type json /dev/stdin > vault.sops.json.new
  mv vault.sops.json.new vault.sops.json
fi
```

Back up the five encrypted files. On the recovery device, verify decryption without printing credentials.

```sh
for secret in postgres runtime migrator engine vault; do
  SOPS_AGE_KEY_FILE=./recovery.age sops decrypt --input-type json --output-type binary "$secret.sops.json" >/dev/null || exit 1
done
```

The unit decrypts the secrets into `/run/envoyos`. Keep this directory at mode `0700`. Individual files allow reads from non-root containers through Compose secret mounts. Remove the old `user-namespaces.conf` drop-in if it only changed ownership of the PostgreSQL secret. The separate ownership change is no longer needed.

PostgreSQL uses the bootstrap password only for an empty volume. The provisioner initializes new logins and checks existing passwords on each run. If a login fails, restore the matching encrypted secret before retrying. Changing a file alone does not rotate a database password.

## Restore optional inputs on boot

The service recreates `/run/envoyos` after a restart. For each input below, encrypt the entire file with SOPS as binary data. Save it under `/etc/envoyos` with `.sops.json` appended. For example, `providers.env.sops.json` becomes `/run/envoyos/providers.env`. The existing `valkey.sops.json` maps to `valkey_password`.

- Server settings use `providers.env`, `telemetry.env`, `intelligence.env` and `integrations.env`. Use `appearance.env` for [public browser defaults](appearance-settings.md) shared with the edge. Put one unquoted assignment per line in that file.
- Storage and monitoring use `storage`, `axiom_token`, `monitor_password`, `redis_exporter` and `heartbeat.curl`.
- Backup writers use `backup.env`, `backup-storage`, `pgbackrest-writer.conf`, `recovery-signing` and `recovery-public`. Keep restore and retention credentials on separate hosts.
- Add `compose.env.sops.json` only after [migrating the private runtime](release.md#private-runtime). A new installation without this file manages PostgreSQL alone.

For example, in the root Bash session above, read the provider settings from a private file on a memory filesystem.

```bash
sops encrypt --age "$host_recipient,${RECOVERY_RECIPIENT:?}" \
  --input-type binary --output-type json /run/providers.env > providers.env.sops.json.new
mv providers.env.sops.json.new providers.env.sops.json
rm /run/providers.env
```

Back up the encrypted files. Startup stops if a selected input fails decryption or is empty. Use `systemctl restart envoyos.service` during a maintenance window after changing secret mounts so the containers reopen the files.

### Return to database-only mode

After the first full startup, `/etc/envoyos/.runtime-enabled` records that the service owns a runtime. If its encrypted configuration disappears, the next reload or boot fails. Restore `compose.env.sops.json` before retrying. Keep the active checkout and configuration in place through shutdown.

To switch deliberately, stop scheduled writers and run `systemctl stop envoyos.service` with the original files in place. Verify that all services from that recipe stopped. Move `compose.env.sops.json` to secure storage, remove `/etc/envoyos/.runtime-enabled` and start the service. PostgreSQL reuses its volume. The base recipe does not run pgBackRest. Keep the archive overlay if continuous protection is required.

## Provision and verify

Run from the checkout root. Use a reviewed revision and a clean root environment.

```sh
sudo infrastructure/host/provision.sh
sudo systemctl status envoyos.service
sudo docker compose -f /etc/envoyos/compose.yaml ps
sudo docker compose -f /etc/envoyos/compose.yaml exec -T postgres psql -U postgres -d workspace -c 'SELECT version()'
```

Expect one healthy database with no published ports. The one-shot provisioner joins the private database network, installs `vector` and `pg_trgm` in `workspace` and verifies logins as `migrator`, `runtime` and `engine`. Check `journalctl -u envoyos.service` for all three results before [running migrations](../platform/database.md). Confirm the database volume mounts at `/var/lib/postgresql`. Inspect the pinned upstream image with `docker image history --no-trunc` before accepting it. This phase requires no custom database build.

Run provisioning again. Confirm the same volume and records. On a disposable installation, write a sentinel row, reboot the machine, reconnect through private administration and read the same row. Test independent console access and verify that the service restarted. Inspect `journalctl -u envoyos.service` if startup failed.

Use `docker stats --no-stream` during a representative workload. The initial database limits are 1.5 CPUs, 2 GiB memory and 256 processes. Retain bounded local logs. Revisit these limits with actual ingestion, telemetry, backup and restore loads before production.

## Update or recover

1. Record the running revision, image digest and verified recovery point. Review the new Compose diff and check PostgreSQL major-version compatibility.
2. Update the pinned image tag and digest together in the reviewed release. Run provisioning and repeat the health and read checks. If the systemd unit changed, use a maintenance window to restart `envoyos.service`.
3. If the candidate fails, use the independent console to inspect service logs. For a compatible volume, run provisioning from the previous revision to restore its image digest. Preserve the named volume. Never downgrade a database across major versions in place.
4. If the host key is lost, use the offline key to re-encrypt the configuration for a replacement host before starting the service. Restore the last verified backup into an isolated environment if the volume is incompatible.

## Check the source archive on Linux

Run from a clean checkout. The verification image builds the CLI without Git metadata or local research. It does not start a server.

```sh
git archive HEAD | docker build -t workspace-verify:0.0.1 -f infrastructure/host/Verify.Dockerfile -
docker run --rm workspace-verify:0.0.1
```

Expect `workspace` followed by the current version. Update the pinned Node image digest with the workspace runtime.
