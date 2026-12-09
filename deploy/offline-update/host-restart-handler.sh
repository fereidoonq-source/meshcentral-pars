#!/bin/bash
set -Eeuo pipefail

# The deployment supplies a fixed command from a root-owned systemd unit.
# Any text from the caller is checked, never passed to a shell or executable.
if ! IFS= read -r -t 3 -n 19 request || [[ "$request" != restart-and-check ]]; then
    printf '%s\n' REJECTED
    exit 0
fi
if flock -w 4 /run/meshcentral-offline-restart.lock "$@" >&2; then
    printf '%s\n' OK
else
    printf '%s\n' FAILED
fi
