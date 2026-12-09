#!/bin/bash
set -Eeuo pipefail
source_iso=$(realpath "${1:?Original Ubuntu Server ISO required}")
payload=$(realpath "${2:?Staged MeshCentral payload required}")
output=$(realpath -m "${3:?Output ISO path required}")
xorriso=${XORRISO:-xorriso}
[[ ! -e "$output" && "$source_iso" != "$output" ]]
for artifact in autoinstall.yaml setup.sh create-admin.cjs first-login.sh image-id.txt meshcentral-image.tar.gz web.tar.gz; do
    test -s "$payload/$artifact"
done
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
"$xorriso" -osirrox on -indev "$source_iso" \
    -extract /boot/grub/grub.cfg "$work/grub-original.cfg" \
    -extract /md5sum.txt "$work/md5-original.txt"
python3 - "$work" <<'PY'
import hashlib
import re
import sys
from pathlib import Path

work = Path(sys.argv[1])
grub = (work / "grub-original.cfg").read_text()
anchor = "menuentry "
position = grub.index(anchor)
entry = """menuentry "Install Ubuntu and MeshCentral Persian Edition" {
    set gfxpayload=keep
    linux /casper/vmlinuz autoinstall ---
    initrd /casper/initrd
}

"""
(work / "grub.cfg").write_text(grub[:position] + entry + grub[position:])
checksum = hashlib.md5((work / "grub.cfg").read_bytes()).hexdigest()
sums = (work / "md5-original.txt").read_text()
sums, count = re.subn(r"(?m)^[0-9a-f]{32}(\s+\*?\./boot/grub/grub\.cfg)$",
                      lambda match: checksum + match[1], sums)
if count == 0:
    sums = sums.rstrip("\n") + f"\n{checksum}  ./boot/grub/grub.cfg\n"
(work / "md5sum.txt").write_text(sums)
PY
"$xorriso" -indev "$source_iso" -outdev "$output" \
    -map "$work/grub.cfg" /boot/grub/grub.cfg \
    -map "$work/md5sum.txt" /md5sum.txt \
    -map "$payload/autoinstall.yaml" /autoinstall.yaml \
    -map "$payload" /meshcentral \
    -boot_image any replay -commit -end
"$xorriso" -indev "$output" -report_el_torito plain -ls /meshcentral -- -end
cd "$(dirname "$output")"
sha256sum "$(basename "$output")" > "$(basename "$output").sha256"
