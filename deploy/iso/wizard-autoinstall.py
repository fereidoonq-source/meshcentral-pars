"""Generate Subiquity input from answers captured by the graphical installer."""

import ipaddress
import json
import re
import sys


def checked(value, pattern, message):
    if not isinstance(value, str) or re.fullmatch(pattern, value) is None:
        raise ValueError(message)
    return value


def generate(answers):
    interface = checked(answers["interface"], r"[a-zA-Z0-9._-]{1,15}", "Invalid interface name.")
    username = checked(answers["ubuntuUser"], r"[a-z_][a-z0-9_-]{0,31}", "Invalid Ubuntu username.")
    hostname = checked(answers["hostname"], r"[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?", "Invalid hostname.")
    password = checked(answers["ubuntuPasswordHash"], r"\$(?:6|y)\$[^\s:]{12,256}", "Expected a Ubuntu password hash.")
    if answers.get("diskSerial"):
        disk_match = {"serial": checked(answers["diskSerial"], r"[a-zA-Z0-9._:-]{1,128}", "Invalid disk serial.")}
    else:
        disk_match = {"path": checked(answers["diskPath"], r"/dev/[a-zA-Z0-9]+", "Invalid disk device path.")}
    if answers.get("confirmErase") is not True:
        raise ValueError("Disk erase confirmation is required.")

    mesh = ipaddress.IPv4Address(answers["meshIp"])
    mode = answers["mode"]
    if mode == "dhcp":
        link = {"dhcp4": True}
    elif mode == "static":
        host = ipaddress.IPv4Interface(answers["hostCidr"])
        gateway = ipaddress.IPv4Address(answers["gateway"])
        dns = ipaddress.IPv4Address(answers["dns"])
        reserved = {host.network.network_address, host.network.broadcast_address, host.ip}
        if gateway not in host.network or gateway in reserved:
            raise ValueError("Gateway is outside the subnet or reserved.")
        if mesh not in host.network or mesh in reserved | {gateway}:
            raise ValueError("MeshCentral needs a distinct address in the host subnet.")
        link = {
            "dhcp4": False,
            "addresses": [str(host)],
            "routes": [{"to": "default", "via": str(gateway)}],
            "nameservers": {"addresses": [str(dns)]},
        }
    else:
        raise ValueError("Expected DHCP or static IPv4.")

    return {
        "version": 1,
        "refresh-installer": {"update": False},
        "identity": {"hostname": hostname, "username": username, "password": password},
        "network": {"version": 2, "ethernets": {interface: link}},
        "storage": {"layout": {"name": "direct", "match": disk_match}},
        "updates": "all",
    }


if __name__ == "__main__":
    try:
        print(json.dumps(generate(json.load(sys.stdin)), indent=2))
    except (KeyError, TypeError, ValueError) as error:
        sys.exit(f"Invalid installer input: {error}")
