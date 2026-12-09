#!/bin/bash
set -Eeuo pipefail
umask 077
input=${1:?Expected staged updater directory}
origin=${2:?Expected HTTPS panel origin}
[[ "$origin" =~ ^https://[a-zA-Z0-9.-]+(:[0-9]+)?$ ]]
base=/opt/meshcentral
core=$base/node_modules/meshcentral
web=$base/meshcentral-web
tools=/usr/local/lib/meshcentral-offline
units=/etc/systemd/system
drop=$units/meshcentral.service.d/90-offline-update.conf
socket=$units/meshcentral-offline-restart.socket
bridge=$units/meshcentral-offline-restart@.service
updater=$units/meshcentral-offline-updater.service
for target in "$tools" "$drop" "$socket" "$bridge" "$updater" "$core/offline-session-gateway.cjs"; do
    test ! -e "$target"
done
systemctl is-active --quiet meshcentral
curl -kfSs --max-time 5 "$origin/login?lang=fa" -o /dev/null
backup=$(mktemp -d "$base/native-offline-backup.XXXXXX")
stage=$(mktemp -d "$base/native-offline-stage.XXXXXX")
for name in package.json meshcentral.js meshuser.js webserver.js; do
    cp -p "$core/$name" "$stage/"
done
cp -p "$core/"{meshcentral.js,meshuser.js,webserver.js} "$backup/"
cp -p "$web/views/default3.handlebars" "$backup/default3.handlebars"
cp -p "$web/views/translations/default3_fa.handlebars" "$backup/default3_fa.handlebars"
node "$input/remove-upstream-update.mjs" "$stage"
node "$input/add-session-gateway.mjs" "$stage"
for name in meshcentral.js meshuser.js webserver.js offline-session-gateway.cjs; do
    node --check "$stage/$name"
done

rollback() {
    code=$?
    trap - ERR
    systemctl stop meshcentral-offline-updater meshcentral-offline-restart.socket || true
    cp -p "$backup/"{meshcentral.js,meshuser.js,webserver.js} "$core/"
    cp -p "$backup/default3.handlebars" "$web/views/default3.handlebars"
    cp -p "$backup/default3_fa.handlebars" "$web/views/translations/default3_fa.handlebars"
    systemctl disable meshcentral-offline-updater meshcentral-offline-restart.socket || true
    rm -f "$drop" "$socket" "$bridge" "$updater" "$core/offline-session-gateway.cjs"
    if test -d "$tools"; then mv "$tools" "$backup/failed-tools"; fi
    systemctl daemon-reload
    systemctl restart meshcentral
    echo "Rollback: $backup" >&2
    exit "$code"
}
trap rollback ERR
install -d -m 755 "$tools" "$(dirname "$drop")"
install -m 644 "$input/"{update-web.mjs,update-client.js,update.css,update.html,verify-bundle.mjs,apply-bundle.mjs,request-host-restart.mjs,trusted-release.pem} "$tools/"
install -m 755 "$input/host-restart-handler.sh" "$tools/"
cat > "$tools/check-native.sh" <<EOF
#!/bin/bash
set -eu
systemctl restart meshcentral
for i in {1..45}; do
    if curl -kfSs --max-time 2 '$origin/login?lang=fa' -o /dev/null 2>/dev/null; then exit 0; fi
    sleep 1
done
exit 1
EOF
cat > "$tools/request-native.sh" <<'EOF'
#!/bin/sh
exec /usr/bin/node /usr/local/lib/meshcentral-offline/request-host-restart.mjs
EOF
chmod 755 "$tools/"{check-native.sh,request-native.sh}
install -d -o mesh -g mesh -m 750 /var/lib/meshcentral-offline
printf '%s\n' 0.1.0 > /var/lib/meshcentral-offline/release.txt
chown mesh:mesh /var/lib/meshcentral-offline/release.txt
sed 's/SocketGroup=meshcentral-updater/SocketGroup=mesh/' "$input/meshcentral-offline-restart.socket" > "$socket"
sed 's|production-health.sh|check-native.sh|' "$input/meshcentral-offline-restart@.service" > "$bridge"
cat > "$updater" <<'EOF'
[Unit]
Description=MeshCentral signed offline updater
Requires=meshcentral-offline-restart.socket
After=meshcentral-offline-restart.socket

[Service]
User=mesh
Group=mesh
RuntimeDirectory=meshcentral-offline
RuntimeDirectoryMode=0750
Environment=MESH_OFFLINE_SOCKET=/run/meshcentral-offline/updater.sock
Environment=MESH_OFFLINE_RESTART_SOCKET=/run/meshcentral-offline-restart/control.sock
ExecStart=/usr/bin/node /usr/local/lib/meshcentral-offline/update-web.mjs /usr/local/lib/meshcentral-offline/trusted-release.pem /opt/meshcentral/meshcentral-web /var/lib/meshcentral-offline /usr/local/lib/meshcentral-offline/request-native.sh
Restart=on-failure
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=strict
ProtectHome=yes
RestrictAddressFamilies=AF_UNIX
ReadWritePaths=/opt/meshcentral/meshcentral-web /var/lib/meshcentral-offline

[Install]
WantedBy=multi-user.target
EOF
cat > "$drop" <<EOF
[Service]
Environment=MESH_OFFLINE_SOCKET=/run/meshcentral-offline/updater.sock
Environment=MESH_OFFLINE_ORIGIN=$origin
EOF
chmod 644 "$drop" "$socket" "$bridge" "$updater"
for name in meshcentral.js meshuser.js webserver.js; do
    cat "$stage/$name" > "$core/$name"
done
install -m 644 "$stage/offline-session-gateway.cjs" "$core/"
python3 - "$web/views" <<'PY'
import sys
from pathlib import Path
root = Path(sys.argv[1])
for name, label in [('default3.handlebars', 'Offline update from file'),
                    ('translations/default3_fa.handlebars', 'به‌روزرسانی از فایل')]:
    path = root / name
    text = path.read_text()
    anchor = '<div id="p2ServerActions">'
    if text.count(anchor) != 1 or 'offlineUpdateEntry' in text:
        raise RuntimeError(f'Unexpected template: {path}')
    text = text.replace(anchor, anchor + '\n                        <p id="offlineUpdateEntry" hidden><a href="offline-update/">' + label + '</a></p>')
    # Reveal the entry once the authenticated account data is available.
    anchor = 'userinfo = message.userinfo;'
    if text.count(anchor) != 1:
        raise RuntimeError(f'Unexpected user handler: {path}')
    text = text.replace(anchor, anchor + '\n                    Q("offlineUpdateEntry").hidden = userinfo.siteadmin !== 0xFFFFFFFF;')
    path.write_text(text)
PY
systemctl daemon-reload
systemctl enable --now meshcentral-offline-restart.socket meshcentral-offline-updater
for i in {1..15}; do
    if test -S /run/meshcentral-offline/updater.sock; then break; fi
    sleep 1
done
curl -fsS --unix-socket /run/meshcentral-offline/updater.sock -X POST -H 'X-Update-Id: status' http://localhost/apply
"$tools/check-native.sh"
test "$(curl -ksS -o /dev/null -w '%{http_code}' "$origin/offline-update/")" = 403
trap - ERR
printf '\nNative offline updater enabled. Backup: %s\n' "$backup"
