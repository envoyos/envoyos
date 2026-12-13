#!/bin/sh
# The publisher substitutes the release identity and public key before signing.
set -eu
install_cli() (
  umask 077
  repository='@REPOSITORY@'
  version='@VERSION@'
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
  work=$(mktemp -d "$bin/.personal-os.XXXXXXXX")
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
  signed=$(sed -n '1s/^# personal-os //p' checksums.txt)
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

  archive="personal-os-$os-$cpu.tar.gz"
  digest=$(awk -v file="$archive" '$2 == file { print $1 }' checksums.txt)
  fetch "$source/download/v$version/$archive" "$archive"
  actual=$(openssl dgst -sha256 -r "$archive" | awk '{ print $1 }')
  [ -n "$digest" ] && [ "$actual" = "$digest" ] || { echo 'Invalid archive checksum.' >&2; exit 1; }
  tar -xzf "$archive" personal-os
  chmod 755 personal-os
  [ "$(./personal-os --version)" = "personal-os v$version" ] || { echo 'Unexpected executable version.' >&2; exit 1; }
  mv -f personal-os "$bin/personal-os"
  echo "Installed personal-os $version in $bin"
  case ":${PATH:-}:" in
    *":$bin:"*) ;;
    *) echo "Add $bin to PATH in your shell profile." ;;
  esac
)
install_cli "$@"
