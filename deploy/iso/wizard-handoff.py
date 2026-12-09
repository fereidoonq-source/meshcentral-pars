"""Prepare validated installer inputs without starting a disk operation."""

import argparse
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import tempfile


spec = importlib.util.spec_from_file_location(
    "wizard_autoinstall", Path(__file__).with_name("wizard-autoinstall.py")
)
autoinstall = importlib.util.module_from_spec(spec)
spec.loader.exec_module(autoinstall)


def inventory():
    disks = json.loads(subprocess.check_output(
        ["lsblk", "--json", "--nodeps", "--bytes", "--output",
         "NAME,TYPE,SIZE,SERIAL,MODEL,RO,RM"],
        text=True,
    ))["blockdevices"]
    eligible = [
        {"name": disk["name"], "path": "/dev/" + disk["name"], "serial": disk["serial"],
         "size": disk["size"], "model": disk["model"]}
        for disk in disks
        if disk["type"] == "disk" and not disk["ro"] and not disk["rm"]
    ]
    interfaces = sorted(
        path.name for path in Path("/sys/class/net").iterdir()
        if (path / "device").exists()
    )
    return {"disks": eligible, "interfaces": interfaces}


def prepare(answers, hardware):
    if answers.get("interface") not in hardware["interfaces"]:
        raise ValueError("Selected network interface is unavailable.")
    match_key = "serial" if answers.get("diskSerial") else "path"
    selected = answers["diskSerial"] if match_key == "serial" else answers["diskPath"]
    matches = [
        disk for disk in hardware["disks"]
        if disk[match_key] == selected
    ]
    if len(matches) != 1:
        raise ValueError("The chosen disk must match exactly one eligible device.")
    config = autoinstall.generate(answers)
    admin = autoinstall.checked(
        answers["meshUser"], r"[a-zA-Z][a-zA-Z0-9._-]{2,31}", "Invalid MeshCentral username."
    )
    return {
        "autoinstall": config,
        "meshcentral": {
            "interface": answers["interface"],
            "ipv4": answers["meshIp"],
            "username": admin,
        },
    }


def write_private(output, data):
    output = output.resolve()
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=output.parent,
                                         prefix=".wizard-", delete=False) as handle:
            temporary = Path(handle.name)
            json.dump(data, handle, indent=2)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, output)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inventory", action="store_true")
    parser.add_argument("--answers", type=Path)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    hardware = inventory()
    if args.inventory:
        print(json.dumps(hardware, indent=2))
        return
    if not args.answers or not args.output:
        parser.error("--answers and --output are required unless listing hardware")
    try:
        answers = json.loads(args.answers.read_text(encoding="utf-8"))
        write_private(args.output, prepare(answers, hardware))
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.exit(1, f"Could not prepare installer inputs: {error}\n")


if __name__ == "__main__":
    main()
