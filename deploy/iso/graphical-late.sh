#!/bin/bash
set -Eeuo pipefail
runtime=/run/meshcentral-wizard/private
trap 'echo failed > "$runtime/phase"' ERR
payload=/target/opt/meshcentral-installer
install -d -m 755 "$payload/offline-tools"
media=/cdrom/meshcentral
install -m 644 "$media/"{web.tar.gz,meshcentral-image.tar.gz,image-id.txt,create-admin.cjs} "$payload/"
install -m 755 "$media/setup.sh" "$payload/"
cp -a "$media/offline-tools/." "$payload/offline-tools/"
install -m 600 "$runtime/meshcentral.json" "$payload/unattended.json"
install -m 644 "$media/meshcentral-first-boot.service" /target/etc/systemd/system/
systemctl --root=/target enable meshcentral-first-boot.service
rm -f "$runtime/meshcentral.json"
echo rebooting > "$runtime/phase"
