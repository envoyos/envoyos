#!/bin/sh
set -eu
umask 077
begin_kit() {
  marker=$1
  cp "$marker/evidence/generation" /tmp/kit-start
  test ! -e "$marker/agent-busy" && test ! -e "$marker/updating.json" && test ! -e "$marker/domain.pending" || { echo "Wait for updates and domain changes to finish." >&2; exit 1; }
}
pack() {
  # Every kit names its layout version, which recovery checks before reading anything else.
  printf '1\n' >/tmp/kit-format
  # A status refresh may replace a file while tar walks the agent state. Start over
  # rather than accepting a partial archive. end_kit still checks the generation.
  tar -cf /tmp/kit.tar "$@" -C /tmp kit-format || {
    test "$?" = 1 || exit 1
    sleep 1
    tar -cf /tmp/kit.tar "$@" -C /tmp kit-format
  }
}
end_kit() {
  if [ -e "$marker/agent-busy" ] || [ -e "$marker/domain.pending" ] || ! cmp -s "$marker/evidence/generation" /tmp/kit-start; then
    echo "Configuration changed. Generate another kit." >&2
    exit 1
  fi
  cp /tmp/kit-start "$marker/kit-saved"
  cp /tmp/kit-start "$marker/evidence/saved.tmp"
  chmod 644 "$marker/evidence/saved.tmp"
  mv "$marker/evidence/saved.tmp" "$marker/evidence/saved"
}
case "${1:-}" in
  restore-kit|restore-browser-kit|finish-recovery|rotate) exec sh /maintenance/credentials.sh "$1" ;;
  keys) exec sh /maintenance/keys.sh ;;
  portable)
    chown postgres:postgres /archive /reports
    chmod 700 /archive
    chmod 755 /reports
    exec sh /provision/provision.sh ;;
  provision)
    PGPASSWORD="$(cat /keys/admin/postgres_password)"
    RUNTIME_PASSWORD="$(cat /keys/server/runtime_password)"
    ENGINE_PASSWORD="$(cat /keys/server/engine_password)"
    MIGRATOR_PASSWORD="$(cat /keys/migrate/migrator_password)"
    export PGPASSWORD RUNTIME_PASSWORD ENGINE_PASSWORD MIGRATOR_PASSWORD
    exec sh /provision/provision.sh ;;
  portable-kit)
    cd /installation
    begin_kit /managed
    pack secrets state .env env publisher.pem state.json branding
    file="/export/recovery-$(date -u +%Y%m%dT%H%M%S).age"
    test ! -e "$file"
    age -p -o "$file.pending" /tmp/kit.tar
    mv "$file.pending" "$file"
    end_kit
    echo "Copy backups/${file##*/} off this server. Store the passphrase separately." ;;
  kit)
    cd /keys
    begin_kit managed
    sha256sum --quiet -c /database/.envoyos
    pack admin migrate server backup managed providers
    age -p -a /tmp/kit.tar
    end_kit ;;
  backup) shift; exec sh /maintenance/backup.sh "$@" ;;
  *) echo "Use keys, provision, kit, restore-kit, rotate or backup." >&2; exit 2 ;;
esac
