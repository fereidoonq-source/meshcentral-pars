#!/bin/bash
set -Eeuo pipefail
umask 077
media=/cdrom/meshcentral
runtime=/run/meshcentral-wizard
install -d -m 755 "$runtime"
install -d -m 700 "$runtime/private"
export DEBIAN_FRONTEND=noninteractive
apt-get -o Acquire::Retries=2 update
apt-get -y --no-install-recommends install \
    xserver-xorg-core xserver-xorg-input-libinput xserver-xorg-video-vmware \
    xauth python3-pyqt5.qtwebengine

useradd --system --no-create-home --home-dir "$runtime/home" meshwizard
install -d -o meshwizard -g meshwizard -m 700 "$runtime/home"
auth=$runtime/home/Xauthority
touch "$auth"
xauth -f "$auth" add :0 MIT-MAGIC-COOKIE-1 "$(openssl rand -hex 16)"
chown meshwizard:meshwizard "$auth"

python3 "$media/wizard-server.py" --font "$media/vazirmatn.woff2" \
    --output "$runtime/private/handoff.json" >"$runtime/wizard.log" 2>&1 &
server_pid=$!
openvt -c 8 -s -- /usr/lib/xorg/Xorg :0 vt8 -nolisten tcp -auth "$auth" \
    >"$runtime/xorg.log" 2>&1
for attempt in {1..20}; do
    [[ ! -S /tmp/.X11-unix/X0 ]] || break
    sleep 1
done
test -S /tmp/.X11-unix/X0
runuser -u meshwizard -- env HOME="$runtime/home" DISPLAY=:0 XAUTHORITY="$auth" \
    QTWEBENGINE_CHROMIUM_FLAGS=--disable-gpu /usr/bin/python3 "$media/wizard-kiosk.py" \
    >"$runtime/kiosk.log" 2>&1 &
kiosk_pid=$!
while [[ ! -s "$runtime/private/handoff.json" ]]; do
    kill -0 "$server_pid" "$kiosk_pid"
    sleep 1
done
python3 "$media/graphical-config.py" "$runtime/private/handoff.json" /autoinstall.yaml
printf '%s\n' installing > "$runtime/private/phase"
