#!/bin/bash
set -Eeuo pipefail
umask 077
runtime=${1:?}
media=/cdrom/meshcentral
trap 'touch "$runtime/cancelled"' EXIT
export LC_ALL=C.UTF-8
if command -v setfont >/dev/null && setfont "$media/terminal-persian.psf" 2>/dev/null; then
    printf '\033%%G'
    export MESH_WIZARD_PERSIAN=1
fi
python3 "$media/terminal-wizard.py" --output "$runtime/handoff.json"
test -s "$runtime/handoff.json"
trap - EXIT
exec python3 "$media/terminal-wizard.py" --progress "$runtime/phase"
