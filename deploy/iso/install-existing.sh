#!/bin/bash
set -Eeuo pipefail
umask 077
export LC_ALL=C.UTF-8
[[ $(id -u) == 0 ]] || { echo 'Run this installer with sudo.' >&2; exit 1; }
. /etc/os-release
[[ $ID == ubuntu && $VERSION_ID == 24.04 && $(dpkg --print-architecture) == amd64 ]] || {
    echo 'This package requires Ubuntu Server 24.04 amd64.' >&2
    exit 1
}
[[ -t 0 && -t 1 && "${TERM:-dumb}" != dumb ]] || {
    echo 'Run the wizard from an interactive Ubuntu console or SSH session.' >&2
    exit 1
}
if [[ -d /opt/meshcentral && -n $(find /opt/meshcentral -mindepth 1 -maxdepth 1 -print -quit) ]]; then
    echo 'Existing MeshCentral files found in /opt/meshcentral. Use the update workflow.' >&2
    exit 1
fi
payload=$(cd -- "$(dirname -- "$0")" && pwd)
if ! command -v python3 >/dev/null || ! python3 -c 'import curses' >/dev/null 2>&1; then
    echo 'Installing the Python terminal runtime for the wizard.'
    apt-get update
    DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends python3
fi
state=$(mktemp -d)
font_saved=false
cleanup() {
    if "$font_saved"; then setfont "$state/original.psf" 2>/dev/null || true; fi
    rm -f -- "$state/answers.json" "$state/original.psf"
    rmdir -- "$state"
}
trap cleanup EXIT

if [[ $(tty) =~ ^/dev/tty[0-9]+$ ]] && command -v setfont >/dev/null &&
   setfont -O "$state/original.psf" 2>/dev/null; then
    font_saved=true
    if setfont "$payload/terminal-persian.psf" 2>/dev/null; then
        printf '\033%%G'
        export MESH_WIZARD_PERSIAN=1
    fi
fi
python3 "$payload/terminal-wizard.py" --existing "$state/answers.json"
[[ -s "$state/answers.json" ]] || exit 0

packages=()
command -v curl >/dev/null || packages+=(curl)
command -v arping >/dev/null || packages+=(iputils-arping)
command -v docker >/dev/null || packages+=(docker.io)
if ! docker compose version >/dev/null 2>&1; then
    if dpkg-query -W -f='${db:Status-Abbrev}' docker-ce 2>/dev/null | grep -q '^ii'; then
        packages+=(docker-compose-plugin)
    else
        packages+=(docker-compose-v2)
    fi
fi
if ((${#packages[@]})); then
    apt-get update
    DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends "${packages[@]}"
fi
bash "$payload/setup.sh" "$state/answers.json"
