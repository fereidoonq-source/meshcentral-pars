#!/bin/bash
set -Eeuo pipefail
umask 077
media=/cdrom/meshcentral
runtime=/run/meshcentral-wizard/private
install -d -m 700 "$runtime"
openvt -c 8 -s -- env TERM=linux bash "$media/terminal-session.sh" "$runtime"
for ((waited = 0; waited < 3600; waited++)); do
    test ! -f "$runtime/cancelled" || exit 1
    if test -s "$runtime/handoff.json"; then
        python3 "$media/graphical-config.py" "$runtime/handoff.json" /autoinstall.yaml
        echo installing > "$runtime/phase"
        exit 0
    fi
    sleep 1
done
echo 'No confirmed MeshCentral installation settings were received.' >&2
exit 1
