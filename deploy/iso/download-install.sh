#!/bin/bash
set -Eeuo pipefail
umask 077
url=${1:?Pass the HTTPS download URL for the versioned installer archive}
sha=${2:?Pass the published SHA-256 for the installer archive}
[[ "$url" == https://* && "$sha" =~ ^[0-9a-fA-F]{64}$ ]] || {
    echo 'Expected an HTTPS URL and a SHA-256 checksum.' >&2
    exit 1
}
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
curl -fLSs --proto '=https' --proto-redir '=https' "$url" -o "$work/installer.tar.gz"
printf '%s  %s\n' "${sha,,}" "$work/installer.tar.gz" | sha256sum -c
tar -xzf "$work/installer.tar.gz" --no-same-owner -C "$work"
sudo bash "$work/meshcentral-installer/install.sh"
