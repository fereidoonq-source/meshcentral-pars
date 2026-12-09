#!/bin/bash
set -Eeuo pipefail
umask 022
[[ $(id -u) == 0 ]] || { echo 'Run this wizard with sudo.' >&2; exit 1; }
. /etc/os-release
[[ $ID == ubuntu && $VERSION_ID == 24.04 ]] || { echo 'Ubuntu 24.04 is required.' >&2; exit 1; }
payload=$(cd -- "$(dirname -- "$0")" && pwd)
root=/opt/meshcentral
image=meshcentral-fa:1.3.2-offline-session-lab
[[ ! -e "$root/compose.yaml" ]] || { echo "A Compose deployment already exists at $root." >&2; exit 1; }

config=${1:-}
if [[ -n "$config" ]]; then
    mapfile -t supplied < <(python3 - "$config" <<'PY'
import json
import sys
with open(sys.argv[1]) as handle:
    config = json.load(handle)
for key in ('interface', 'ipv4', 'username', 'passwordHash'):
    value = config[key]
    if not isinstance(value, str) or not value or '\n' in value or '\r' in value:
        sys.exit('Invalid MeshCentral setup input.')
    print(value)
PY
)
    [[ ${#supplied[@]} == 4 ]] || exit 1
fi

echo 'MeshCentral Persian Edition | Network setup'
ip -br -4 address
route=$(ip -4 route show default | head -n 1)
iface=$(awk '{for(i=1;i<NF;i++) if($i=="dev") print $(i+1)}' <<< "$route")
gateway=$(awk '{for(i=1;i<NF;i++) if($i=="via") print $(i+1)}' <<< "$route")
if [[ -n "$config" ]]; then
    iface=${supplied[0]}
    gateway=$(ip -4 route show default dev "$iface" | awk 'NR==1 && $2=="via" {print $3}')
    address=${supplied[1]}
else
    read -rp "Interface [$iface]: " value
    iface=${value:-$iface}
    read -rp "Gateway [$gateway]: " value
    gateway=${value:-$gateway}
    read -rp 'Static IPv4 address for MeshCentral: ' address
fi
[[ "$iface" =~ ^[a-zA-Z0-9._-]+$ && -e /sys/class/net/$iface ]]
host=$(ip -4 -o address show dev "$iface" scope global | awk 'NR==1 {print $4}')
[[ -n "$host" ]] || { echo 'The selected interface needs an IPv4 address.' >&2; exit 1; }
subnet=$(python3 - "$host" "$gateway" "$address" <<'PY'
import ipaddress
import sys
host = ipaddress.IPv4Interface(sys.argv[1])
gateway, address = map(ipaddress.IPv4Address, sys.argv[2:])
net = host.network
reserved = {net.network_address, net.broadcast_address, host.ip}
if gateway not in net or address not in net or gateway in reserved or address in reserved | {gateway}:
    sys.exit('Choose a free address and gateway in the Ubuntu interface subnet.')
print(net)
PY
)
if ip -4 -o addr show | awk '{sub(/\/.*/, "", $4); print $4}' | grep -Fxq "$address"; then
    echo 'The address already belongs to this Ubuntu host.' >&2
    exit 1
fi
if [[ -n "$config" ]]; then
    admin=${supplied[2]}
    password=${supplied[3]}
    hash_arg=--hashed
    unset supplied
else
    read -rp 'MeshCentral administrator username: ' admin
    hash_arg=
fi
[[ "$admin" =~ ^[a-zA-Z][a-zA-Z0-9._-]{2,31}$ ]] || { echo 'Enter a username of 3 to 32 characters.' >&2; exit 1; }
if [[ -z "$config" ]]; then
read -rsp 'MeshCentral administrator password: ' password
printf '\n'
read -rsp 'Repeat the administrator password: ' repeated
printf '\n'
[[ ${#password} -ge 12 && ${#password} -le 256 && "$password" == "$repeated" ]] || {
    echo 'Use a matching password between 12 and 256 characters.' >&2
    exit 1
}
unset repeated
printf '\nUbuntu %s on %s\nMeshCentral https://%s\nNetwork %s via %s\n' "$host" "$iface" "$address" "$subnet" "$gateway"
read -rp 'Start installation? [y/N] ' confirm
[[ "$confirm" == [yY] ]] || exit 0
fi

if [[ -z "$config" ]]; then
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get -y upgrade
DEBIAN_FRONTEND=noninteractive apt-get -y install docker.io docker-compose-v2 iputils-arping curl
fi
arping -D -q -I "$iface" -c 3 -w 5 "$address" || { echo 'Another host may already use the address.' >&2; exit 1; }
systemctl enable --now docker
docker image load -i "$payload/meshcentral-image.tar.gz"
[[ $(docker image inspect "$image" --format '{{.Id}}') == "$(cat "$payload/image-id.txt")" ]]

install -d -m 755 "$root" "$root/web" "$root/offline-tools"
install -d -m 700 "$root/data" "$root/files" "$root/backup" "$root/offline-state" "$root/session"
tar -xzf "$payload/web.tar.gz" -C "$root/web" --no-same-owner
cp -a "$payload/offline-tools/." "$root/offline-tools/"
printf '%s\n' 0.1.0 > "$root/offline-state/release.txt"
getent group meshcentral-updater >/dev/null || groupadd --system meshcentral-updater
restart_gid=$(getent group meshcentral-updater | cut -d: -f3)
install -d -m 755 /usr/local/lib/meshcentral-offline
install -m 755 "$root/offline-tools/"{host-restart-handler.sh,production-health.sh} /usr/local/lib/meshcentral-offline/
install -m 644 "$root/offline-tools/"{meshcentral-offline-restart.socket,meshcentral-offline-restart@.service} /etc/systemd/system/
printf '%s\n' '#!/bin/sh' 'exec node /tools/request-host-restart.mjs' > "$root/offline-tools/check.sh"
chmod 755 "$root/offline-tools/check.sh"
cat > "$root/data/config.json" <<EOF
{
  "settings": {
    "cert": "$address",
    "port": 443,
    "redirPort": 80,
    "selfUpdate": false,
    "plugins": { "enabled": false }
  },
  "domains": {
    "": {
      "title": "MeshCentral",
      "title2": "Persian Edition",
      "newAccounts": false,
      "showLanguageSelect": "top",
      "sitestyle": 3,
      "minify": false
    }
  }
}
EOF
chmod 600 "$root/data/config.json"
printf '%s' "$password" | docker run --rm -i --network none \
    -v "$root/data:/opt/meshcentral/meshcentral-data" \
    -v "$payload/create-admin.cjs:/create-admin.cjs:ro" \
    --entrypoint node "$image" /create-admin.cjs "$admin" ${hash_arg:+"$hash_arg"}
unset password
cat > "$root/compose.yaml" <<EOF
services:
  meshcentral:
    image: $image
    pull_policy: never
    restart: unless-stopped
    environment:
      TZ: Asia/Tehran
      NODE_ENV: production
      DYNAMIC_CONFIG: "false"
      MESH_OFFLINE_SOCKET: /session/updater.sock
      MESH_OFFLINE_ORIGIN: https://$address
    volumes:
      - ./data:/opt/meshcentral/meshcentral-data
      - ./files:/opt/meshcentral/meshcentral-files
      - ./web:/opt/meshcentral/meshcentral-web
      - ./backup:/opt/meshcentral/meshcentral-backups
      - ./session:/session
    networks:
      lan:
        ipv4_address: $address
  updater:
    image: $image
    pull_policy: never
    restart: unless-stopped
    network_mode: none
    entrypoint: [node, /tools/update-web.mjs, /tools/trusted-release.pem, /web, /state, /tools/check.sh]
    cap_drop: [ALL]
    security_opt: [no-new-privileges:true]
    group_add: ["$restart_gid"]
    environment:
      MESH_OFFLINE_SOCKET: /session/updater.sock
      MESH_OFFLINE_RESTART_SOCKET: /restart/control.sock
    volumes:
      - ./session:/session
      - ./offline-state:/state
      - ./offline-tools:/tools:ro
      - ./web:/web
      - /run/meshcentral-offline-restart:/restart:ro
networks:
  lan:
    driver: ipvlan
    driver_opts:
      parent: "$iface"
      ipvlan_mode: l2
    ipam:
      config:
        - subnet: "$subnet"
          gateway: "$gateway"
          ip_range: "$address/32"
EOF
systemctl daemon-reload
systemctl enable --now meshcentral-offline-restart.socket
cd "$root"
docker compose config --quiet
docker compose up -d --pull never
/usr/local/lib/meshcentral-offline/production-health.sh
curl -fsS --unix-socket "$root/session/updater.sock" -X POST -H 'X-Update-Id: status' http://localhost/apply
touch "$root/.installation-complete"
printf '\nMeshCentral is ready at https://%s\nOpen it from a LAN computer and sign in as %s.\n' "$address" "$admin"
