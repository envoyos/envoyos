#!/bin/sh
# The publisher substitutes the release identity and public key before signing.
set -eu
repository='@REPOSITORY@'
version='@VERSION@'
case "$version" in @*) echo 'Download install.sh from a signed GitHub release.' >&2; exit 1 ;; esac

install_cli() (
  umask 077
  source="https://github.com/$repository/releases"
  metadata="$source/download/v$version"
  if [ -n "${1:-}" ]; then metadata="$source/latest/download"; fi

  case "$(uname -s)" in
    Linux) os=linux ;;
    Darwin) os=darwin ;;
    *) echo 'Supported systems are Linux and macOS.' >&2; exit 1 ;;
  esac
  case "$(uname -m)" in
    arm64|aarch64) cpu=arm64 ;;
    x86_64|amd64) cpu=amd64 ;;
    *) echo 'Supported processors are arm64 and amd64.' >&2; exit 1 ;;
  esac

  bin="$HOME/.local/bin"
  mkdir -p "$bin"
  work=$(mktemp -d "$bin/.envoyos.XXXXXXXX")
  trap 'rm -rf "$work"' EXIT
  trap 'exit 1' INT TERM HUP
  cd "$work"
  cat >publisher.pem <<'PEM'
@PUBLIC_KEY@
PEM
  fetch() {
    curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --retry 2 "$1" -o "$2"
  }
  fetch "$metadata/checksums.txt" checksums.txt
  fetch "$metadata/checksums.sig" checksums.sig
  if ! openssl pkeyutl -verify -pubin -inkey publisher.pem -rawin -in checksums.txt -sigfile checksums.sig; then
    echo 'Signature verification failed. Check the publisher key and use OpenSSL 3 or later.' >&2
    exit 1
  fi
  signed=$(sed -n '1s/^# envoyos //p' checksums.txt)
  if [ -n "${1:-}" ]; then
    if ! awk -v old="$1" -v new="$signed" 'BEGIN {
      if (new !~ /^[0-9]+\.[0-9]+\.[0-9]+$/) exit 1
      split(old, a, /[.-]/); split(new, b, /[.]/)
      for (i = 1; i <= 3; i++) if (a[i]+0 != b[i]+0) exit (a[i]+0 > b[i]+0)
    }'; then
      echo 'Refusing a downgrade or invalid stable version.' >&2
      exit 1
    fi
    if [ "$1" = "$signed" ]; then echo "Already running $signed"; exit 0; fi
    version=$signed
  fi
  [ "$signed" = "$version" ] || { echo 'Unexpected version.' >&2; exit 1; }

  archive="envoyos-$os-$cpu.tar.gz"
  digest=$(awk -v file="$archive" '$2 == file { print $1 }' checksums.txt)
  fetch "$source/download/v$version/$archive" "$archive"
  actual=$(openssl dgst -sha256 -r "$archive" | awk '{ print $1 }')
  [ -n "$digest" ] && [ "$actual" = "$digest" ] || { echo 'Invalid archive checksum.' >&2; exit 1; }
  tar -xzf "$archive" envoyos
  chmod 755 envoyos
  [ "$(./envoyos --version)" = "envoyos v$version" ] || { echo 'Unexpected executable version.' >&2; exit 1; }
  mv -f envoyos "$bin/envoyos"
  echo "Installed envoyos $version in $bin"
  case ":${PATH:-}:" in
    *":$bin:"*) ;;
    *) echo "Add $bin to PATH in your shell profile." ;;
  esac
)

fail() {
  printf 'EnvoyOS: %s\n' "$*" >&2
  exit 1
}

preflight() {
  [ "$(uname -s)" = Linux ] || fail 'The server needs Linux. On macOS or Windows use a Linux VM or the development stack.'
  case "$(uname -m)" in aarch64|arm64|amd64|x86_64) ;; *) fail 'Use AMD64 or ARM64 Linux.' ;; esac
  for tool in awk curl openssl tar sed df getent getconf mktemp tr; do
    command -v "$tool" >/dev/null || fail "Install $tool first."
  done
  case "$(openssl version)" in 'OpenSSL 3.'*|'OpenSSL 4.'*) ;; *) fail 'Install OpenSSL 3 or later.' ;; esac
  case "$directory" in /*) ;; *) fail 'Use an absolute --dir path.' ;; esac
  [ ! -e "$directory" ] && [ ! -L "$directory" ] || fail "$directory already exists. Use the CLI there or choose a new --dir."
  parent=$(dirname "$directory")
  [ -d "$parent" ] && [ -w "$parent" ] || fail "Choose a writable parent directory. Cannot use $parent."
  case "$port" in ''|0*|*[!0-9]*) fail 'Invalid loopback port.' ;; esac
  [ "$port" -ge 1024 ] && [ "$port" -le 65535 ] || fail 'Use a loopback port from 1024 to 65535.'
  if [ "$recover" = yes ]; then
    ports=$port
    echo "Private recovery wizard on 127.0.0.1:$port. New directory: $directory"
    return
  fi
  case "$domain" in ''|*[!a-z0-9.-]*) fail 'Use a lowercase DNS domain without a scheme, port or path.' ;; esac
  printf '%s\n' "$domain" | awk -F '[.]' '
    NF < 2 || length > 245 || $NF !~ /^[a-z][a-z]+$/ {exit 1}
    {for(i=1; i<=NF; i++) if (!length($i) || length($i)>63 || $i ~ /^-|-$|^$/) exit 1}
  ' || fail 'Choose a fully qualified domain.'
  home=$domain
  if [ "$subdomain" = yes ]; then home=home.$domain; fi
  hosts="$home api.$domain console.$domain share.$domain mcp.$domain"
  ports=$port
  if [ "$local_only" = yes ]; then
    [ -z "$apps" ] && [ "$subdomain" = no ] && [ "$proxy" = managed ] ||
      fail '--local cannot be combined with app hosts, home subdomains or external proxies.'
    ports="443 $port"
  elif [ "$proxy" = managed ]; then
    ports="80 443 $port"
    case "$domain" in localhost|*.localhost|*.test|*.local|*.invalid|*.internal|*.example|*.lan)
      fail 'Managed HTTPS needs a public domain. Use --external-proxy with trusted private HTTPS.' ;;
    esac
    case "$apps" in *[!a-z0-9,-]*|,*|*,|*,,*) fail 'Use comma-separated app labels.' ;; esac
    for label in $(printf '%s' "$apps" | tr ',' ' '); do
      case "$label" in -*|*-) fail 'Invalid app label.' ;; esac
      [ ${#label} -le 63 ] || fail 'App label too long.'
      case " $hosts " in *" $label.$domain "*) fail 'Duplicate app hostname.' ;; esac
      hosts="$hosts $label.$domain"
    done
  elif [ -n "$apps" ]; then
    fail 'Configure app hosts on your external proxy instead of using --https-apps.'
  fi
  for host in $hosts; do
    [ ${#host} -le 253 ] || fail "Hostname too long: $host"
    [ "$local_only" = yes ] || getent ahosts "$host" >/dev/null || fail "Set DNS for $host and rerun."
  done
  [ -r /proc/net/tcp ] || fail 'Cannot inspect listening TCP ports on this host.'
  for number in $ports; do
    hex=$(printf '%04X' "$number")
    awk -v port="$hex" '$4 == "0A" && $2 ~ (":" port "$") {exit 1}' /proc/net/tcp* ||
      fail "TCP $number is busy. Choose --external-proxy or change --port. No services were stopped."
  done
  free=$(df -Pk "$parent" | awk 'END {print $4}')
  [ "$free" -ge 10485760 ] || echo 'Warning: under 10 GiB free on the installation filesystem. Check Docker and backup space.' >&2
  awk '/^MemTotal:/ && $2 < 2000000 {print "Warning: under 2 GB RAM. Allow extra memory for apps."}' /proc/meminfo >&2
  if [ "$(getconf _NPROCESSORS_ONLN)" -lt 2 ]; then echo 'Warning: a second CPU is recommended.' >&2; fi
  echo "Hostnames: $hosts"
  echo "HTTPS: $proxy. Private edge: 127.0.0.1:$port. New directory: $directory"
}

# Accept only a file whose single primary key is Docker's release key, so the CDN cannot add or swap keys.
docker_key() {
  GNUPGHOME=$(dirname "$1") gpg --show-keys --with-colons "$1" 2>/dev/null | awk -F: '
    $1 == "pub" {keys++; primary = 1; next}
    primary && $1 == "fpr" {fingerprint = $10; primary = 0}
    END {exit !(keys == 1 && fingerprint == "9DC858229FC7DD38854AE2D88D81803C0EBFCD88")}
  ' || fail "Docker's signing key did not match. Install Docker manually and run the installer again."
}

docker_packages() {
  [ "$packages" = yes ] || fail 'Install Docker Engine and Compose first, or use --install-docker on a fresh Debian or Ubuntu host.'
  [ "$(id -u)" = 0 ] || fail 'Run as root to install Docker packages.'
  [ -r /etc/os-release ] || fail 'Missing distribution information.'
  # shellcheck disable=SC1091
  . /etc/os-release
  case "${ID:-}:${VERSION_CODENAME:-}" in
    ubuntu:jammy|ubuntu:noble|debian:bookworm|debian:trixie) ;;
    *) fail 'Install Docker Engine and Compose manually on this distribution.' ;;
  esac
  [ -d /run/systemd/system ] || fail 'Automatic Docker installation requires systemd.'
  command -v gpg >/dev/null || fail 'Install gpg to verify Docker packages, or install Docker manually.'
  for pkg in docker.io docker-ce docker-ce-cli containerd containerd.io runc podman-docker; do
    if dpkg-query -W -f='${Status}' "$pkg" 2>/dev/null | grep -q 'install ok installed'; then
      fail "Existing $pkg detected. Configure Docker manually without replacing packages."
    fi
  done
  base=https://download.docker.com/linux/$ID
  key=/etc/apt/keyrings/envoyos-docker.asc
  list=/etc/apt/sources.list.d/envoyos-docker.sources
  for f in "$key" "$list" /etc/apt/sources.list.d/docker.* /var/run/docker.sock /etc/docker/daemon.json /var/lib/docker; do
    [ ! -e "$f" ] && [ ! -L "$f" ] || fail "Existing Docker configuration at $f. Finish Docker setup manually."
  done
  echo "Will install Docker Engine, CLI, containerd, Buildx and Compose from $base and enable Docker."
  if [ "$check" = yes ]; then return; fi
  if [ ! -d /etc/apt/keyrings ]; then install -d -m 0755 /etc/apt/keyrings; fi
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  curl -fsSL --proto '=https' --proto-redir '=https' --retry 2 "$base/gpg" -o "$tmp/key"
  docker_key "$tmp/key"
  cat >"$tmp/source" <<EOF
Types: deb
URIs: $base
Suites: $VERSION_CODENAME
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: $key
EOF
  install -m 0644 "$tmp/key" "$key"
  install -m 0644 "$tmp/source" "$list"
  apt-get update </dev/null
  DEBIAN_FRONTEND=noninteractive apt-get install -y --no-remove docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin </dev/null
  systemctl enable --now docker
}

docker_host() {
  case "${DOCKER_HOST:-}" in ''|unix:///var/run/docker.sock|unix:///run/docker.sock) ;; *) fail 'Use the local Docker Engine socket.' ;; esac
  if ! command -v docker >/dev/null; then
    docker_packages
    if [ "$check" = yes ]; then return; fi
  fi
  endpoint=$(docker context inspect --format '{{.Endpoints.docker.Host}}') || fail 'Cannot inspect Docker context.'
  case "$endpoint" in unix:///var/run/docker.sock|unix:///run/docker.sock) ;; *) fail 'Select the local Docker Engine context.' ;; esac
  [ "$(docker info --format '{{.OSType}}')" = linux ] || fail 'Start the local Linux Docker Engine and check socket access.'
  compose=$(docker compose version --short) || fail 'Docker Compose plugin required.'
  printf '%s\n' "$compose" | awk -F. '{sub(/^v/,"",$1); exit !($1+0>2 || ($1+0==2 && $2+0>=30))}' ||
    fail 'Docker Compose 2.30 or newer is required for raw environment files.'
  # NAT-only port mappings can be absent from /proc/net/tcp.
  published=$(docker ps --format '{{.Ports}}') || fail 'Cannot inspect published Docker ports.'
  for number in $ports; do
    case "$published" in *":$number->"*) fail "Docker already publishes port $number. Choose another route." ;; esac
  done
  echo "Docker ready. Compose $compose."
}

workspace() (
  umask 077
  export LC_ALL=C
  domain='' directory="$HOME/envoyos" port='' recover=no apps=''
  proxy=managed packages=no subdomain=no valkey=no check=no local_only=no
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --domain|--dir|--port|--https-apps)
        [ "$#" -gt 1 ] && [ -n "$2" ] || fail "Missing value for $1."
        case "$1" in --domain) domain=$2 ;; --dir) directory=$2 ;; --port) port=$2 ;; --https-apps) apps=$2 ;; esac
        shift ;;
      --check) check=yes ;;
      --local) local_only=yes ;;
      --recover) recover=yes ;;
      --install-docker) packages=yes ;;
      --home-subdomain) subdomain=yes ;;
      --external-proxy) proxy=external ;;
      --valkey) valkey=yes ;;
      --help) echo 'No flags: install the CLI only.
Server: (--domain example.org | --local) [--check] [--dir /absolute/path] [--install-docker]
        [--home-subdomain] [--external-proxy] [--port 8080] [--https-apps tide,notes]
        [--valkey]
Recovery: --recover [--check] [--dir /absolute/path] [--port 28443] [--install-docker]'; exit 0 ;;
      *) fail "Unknown option $1. See --help." ;;
    esac
    shift
  done
  if [ "$recover" = yes ]; then
    [ -z "$domain$apps" ] && [ "$local_only$subdomain$valkey" = nonono ] && [ "$proxy" = managed ] ||
      fail 'Use --recover alone with optional --dir, --port, --check or --install-docker.'
    port=${port:-28443}
  fi
  port=${port:-8080}
  if [ "$local_only" = yes ]; then
    [ -z "$domain" ] || fail 'Choose --local or --domain.'
    domain=workspace.localhost
  elif [ "$domain" = workspace.localhost ]; then
    fail 'Use --local for workspace.localhost.'
  fi
  preflight
  docker_host
  if [ "$check" = yes ]; then echo 'Preflight complete. No changes made.'; exit 0; fi
  install_cli
  cli="$HOME/.local/bin/envoyos"
  if [ "$recover" = yes ]; then
    [ -t 1 ] || fail 'Use a private interactive terminal to receive the recovery link.'
    mkdir -m 700 "$directory"
    cd "$directory"
    exec "$cli" recover-browser --port "$port" </dev/null
  fi
  set -- install --non-interactive --domain "$domain" --port "$port"
  if [ "$proxy" = managed ]; then set -- "$@" --https; fi
  if [ -n "$apps" ]; then set -- "$@" --https-apps "$apps"; fi
  if [ "$subdomain" = yes ]; then set -- "$@" --home-subdomain; fi
  if [ "$valkey" = yes ]; then set -- "$@" --valkey; fi
  mkdir -m 700 "$directory"
  cd "$directory"
  echo "Run future commands in $directory with $cli"
  "$cli" "$@" </dev/null || fail "Installation interrupted. Keep $directory and inspect its state before retrying."
  if [ "$proxy" = managed ]; then
    # ACME may still be provisioning the first certificates after the edge passes its local health check.
    attempts=0
    until report=$("$cli" setup </dev/null); do
      attempts=$((attempts + 1))
      [ "$attempts" -lt 4 ] || fail "Stack started. Check DNS, ports and certificate issuance. Retry $cli setup in $directory."
      echo 'Waiting for HTTPS. Retrying route verification in 10 seconds.'
      sleep 10
    done
    printf '%s\n' "$report" | sed '/^-----BEGIN CERTIFICATE-----$/,/^-----END CERTIFICATE-----$/d'
    if [ "$local_only" = yes ]; then
      printf '%s\n' "$report" | sed -n '/^-----BEGIN CERTIFICATE-----$/,/^-----END CERTIFICATE-----$/p' > workspace.crt
      openssl x509 -in workspace.crt -noout -fingerprint -sha256 || fail 'Cannot export local certificate.'
      echo "Trust $directory/workspace.crt in a dedicated browser profile. Keep this local CA private to that profile."
      echo 'For a remote machine, copy the certificate over SSH and forward local TCP 443 to 127.0.0.1:443 on the host.'
    fi
    if [ -t 1 ]; then
      secret=$("$cli" bootstrap </dev/null) || fail 'Unable to create the private link. Run envoyos bootstrap privately.'
      case "$secret" in *[!A-Za-z0-9_-]*) fail 'Unexpected enrollment response. Run envoyos bootstrap privately.' ;; esac
      [ "${#secret}" -eq 43 ] || fail 'Verify enrollment with envoyos bootstrap.'
      printf 'Private owner setup link (15 minutes, do not share):\nhttps://%s/auth?setup&destination=console#setup=%s\n' "$home" "$secret"
    else
      echo 'Run envoyos bootstrap in a private terminal. Setup links are never printed to redirected output.'
    fi
  else
    echo "Forward the listed names to 127.0.0.1:$port with HTTPS, then run $cli setup."
  fi
)

# The embedded CLI upgrade path supplies the existing version as its only argument.
case "${1:-}" in
  ''|[0-9]*) install_cli "$@" ;;
  *) workspace "$@" ;;
esac
