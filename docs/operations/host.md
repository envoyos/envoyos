# Prepare a private EnvoyOS host

Use a dedicated Linux machine with systemd, a local Docker daemon and SSD storage. Rehearse this on a disposable host first. The current deployment starts PostgreSQL 19 with pgvector and creates the `envoyos` database. Phase 002 adds the application image and edge routes. Phase 003 adds schema management and `envoyos_engine`. Keep production records off this host until the backup and recovery rehearsal passes.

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

In a root Bash session on a fresh VPS, set `ENVOYOS_RECOVERY_RECIPIENT` to that public recipient. Run this once. The host and the recovery device can each decrypt the resulting file.

```bash
set -euo pipefail
umask 077
install -d -m 700 /etc/envoyos
cd /etc/envoyos
test ! -e host.age
test ! -e postgres.sops.json
age-keygen -o host.age
host_recipient=$(age-keygen -y host.age)
openssl rand -hex 32 | sops encrypt --age "$host_recipient,${ENVOYOS_RECOVERY_RECIPIENT:?}" \
  --input-type binary --output-type json /dev/stdin > postgres.sops.json
```

Keep an independent copy of the encrypted JSON. On the recovery device, verify decryption with the recovery key. Do not print the password.

```sh
SOPS_AGE_KEY_FILE=./recovery.age sops decrypt --input-type json --output-type binary postgres.sops.json >/dev/null
```

The unit decrypts the password into a private directory under `/run` before starting Compose. Compose mounts the file as a secret. The bootstrap password initializes an empty volume only. Changing the encrypted file alone will leave an existing database password unchanged.

### Docker hosts with user namespace remapping

Skip this step on standard rootful Docker. When Docker remaps container root, its host UID must be able to read the mounted file. Find the assigned UID for the daemon's remap user in `/etc/subuid`. Add the following systemd drop-in at `/etc/systemd/system/envoyos.service.d/user-namespaces.conf` before provisioning. Replace `MAPPED_UID` with the verified number. Leave the parent directory private.

```ini
[Service]
ExecStartPre=/usr/bin/chown MAPPED_UID /run/envoyos/postgres_password
```

## Provision and verify

Run from the checkout root. Use a reviewed revision and a clean root environment.

```sh
sudo infrastructure/host/provision.sh
sudo systemctl status envoyos.service
sudo docker compose -f /etc/envoyos/compose.yaml ps
sudo docker compose -f /etc/envoyos/compose.yaml exec -T postgres psql -U postgres -d envoyos -c 'SELECT version()'
```

Expect one healthy database with no published ports. Only PostgreSQL joins the internal database network. The edge and application networks are reserved for the next phase. Confirm the database volume mounts at `/var/lib/postgresql`. Inspect the pinned upstream image with `docker image history --no-trunc` before accepting it. This phase requires no custom database build.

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
git archive HEAD | docker build -t envoyos-verify:0.0.1 -f infrastructure/host/Verify.Dockerfile -
docker run --rm envoyos-verify:0.0.1
```

Expect `envoyos v0.0.1`. Update the pinned Node image digest with the workspace runtime.
