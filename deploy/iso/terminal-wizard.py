#!/usr/bin/env python3
"""MeshCentral installer interface for a Linux virtual terminal."""

import argparse
import curses
import importlib.util
import ipaddress
import json
import os
from pathlib import Path
import re
import textwrap
import time


ROOT = Path(__file__).parent
CREDIT = "Fereidoon Qazvini (09128129980)"
spec = importlib.util.spec_from_file_location("wizard_server", ROOT / "wizard-server.py")
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)
HINTS = {}
if os.environ.get("MESH_WIZARD_PERSIAN") == "1":
    HINTS = json.loads((ROOT / "terminal-hints.json").read_text())


def frame(screen):
    screen.erase()
    height, width = screen.getmaxyx()
    if height >= 16 and width >= 32:
        screen.attrset(curses.color_pair(1))
        screen.addstr(1, 2, "+" + "-" * (width - 6) + "+")
        for row in range(2, height - 2):
            screen.addstr(row, 2, "|")
            screen.addstr(row, width - 3, "|")
        screen.addstr(height - 2, 2, "+" + "-" * (width - 6) + "+")


def choose(screen, title, rows):
    selected = 0
    while True:
        frame(screen)
        height, _ = screen.getmaxyx()
        capacity = max(1, height - 11)
        start = max(0, selected - capacity + 1)
        put(screen, 2, "MeshCentral Persian Edition", curses.A_BOLD)
        put(screen, 4, title, curses.A_BOLD)
        for i, row in enumerate(rows[start:start + capacity], start=start):
            put(screen, 6 + i - start,
                ("> " if i == selected else "  ") + row,
                curses.color_pair(2) if i == selected else curses.A_NORMAL)
        put(screen, height - 4, "Arrow keys: move   Enter: select")
        put(screen, height - 3, CREDIT, curses.A_DIM)
        key = screen.getch()
        if key == curses.KEY_UP:
            selected = (selected - 1) % len(rows)
        elif key == curses.KEY_DOWN:
            selected = (selected + 1) % len(rows)
        elif key in (curses.KEY_ENTER, 10, 13):
            return selected


def put(screen, row, text, attr=0):
    height, width = screen.getmaxyx()
    if 0 <= row < height and width > 10:
        screen.addnstr(row, 4, text, width - 8, attr or curses.color_pair(1))


def ask(screen, title, prompt, secret=False, *, example="", hint=""):
    value = []
    curses.curs_set(1)
    try:
        while True:
            frame(screen)
            height, width = screen.getmaxyx()
            size = max(1, min(64, width - 12))
            top = min(9, max(0, height - 8))
            put(screen, 2, "MeshCentral Persian Edition", curses.A_BOLD)
            put(screen, 4, title, curses.A_BOLD)
            put(screen, 6, prompt, curses.A_BOLD)
            if hint in HINTS:
                visual = HINTS[hint]
                put(screen, 7, visual.rjust(max(len(visual), width - 9)))
            put(screen, top, "+" + "-" * (size + 2) + "+")
            edited = "*" * len(value) if secret else "".join(value)
            shown = edited[-(size - 1):] if size > 1 else ""
            put(screen, top + 1, "| " + shown.ljust(size) + " |", curses.color_pair(2))
            put(screen, top + 2, "+" + "-" * (size + 2) + "+")
            if example:
                put(screen, top + 3, example)
            put(screen, height - 4, "Type in the box   Backspace: edit   Enter: continue")
            put(screen, height - 3, CREDIT, curses.A_DIM)
            screen.move(top + 1, min(6 + len(shown), width - 1))
            key = screen.get_wch()
            if key in ("\n", "\r", curses.KEY_ENTER) and value:
                return "".join(value)
            if key in ("\b", "\x7f", curses.KEY_BACKSPACE) and value:
                value.pop()
            elif isinstance(key, str) and key.isprintable() and len(value) < (256 if secret else 4096):
                value.append(key)
    finally:
        curses.curs_set(0)


def run(screen, output):
    common_style(screen)
    hardware = server.handoff.inventory()
    if not hardware["disks"] or not hardware["interfaces"]:
        choose(screen, "No supported disk or network interface was found.", ["Exit"])
        return

    mesh = "1/5  MESHCENTRAL SETTINGS"
    ubuntu = "2/5  UBUNTU SETTINGS"
    ssh = "3/5  SSH ACCESS"
    disk_page = "4/5  DISK"
    review = "5/5  REVIEW"
    while True:
        answers = {"meshIp": ask(screen, mesh, "Static IPv4 address for MeshCentral:", hint="mesh-ip",
                                  example="Example: 192.168.10.45"),
                   "meshUser": ask(screen, mesh, "MeshCentral administrator username:", hint="mesh-user",
                                    example="Example: admin"),
                   "meshPassword": ask(screen, mesh, "MeshCentral administrator password:", True,
                                       hint="mesh-password", example="Use at least 12 characters.")}
        if ask(screen, mesh, "Repeat the MeshCentral password:", True, hint="repeat") != answers["meshPassword"]:
            choose(screen, "The MeshCentral passwords did not match.", ["Try again"])
            continue
        interfaces = hardware["interfaces"]
        answers["interface"] = interfaces[choose(screen, ubuntu, interfaces)]
        answers["mode"] = ("dhcp", "static")[choose(screen, ubuntu, ["DHCP", "Static IPv4"])]
        if answers["mode"] == "static":
            for name, label, example in [("hostCidr", "Ubuntu address and prefix:", "192.168.10.43/24"),
                                          ("gateway", "IPv4 gateway:", "192.168.10.1"),
                                          ("dns", "IPv4 DNS server:", "192.168.10.31")]:
                answers[name] = ask(screen, ubuntu, label, hint=name, example="Example: " + example)
        answers["hostname"] = ask(screen, ubuntu, "Ubuntu hostname:", hint="hostname", example="Example: mesh-test")
        answers["ubuntuUser"] = ask(screen, ubuntu, "Ubuntu username:", hint="ubuntu-user", example="Example: mesh")
        answers["ubuntuPassword"] = ask(screen, ubuntu, "Ubuntu password:", True,
                                         hint="ubuntu-password", example="Use at least 12 characters.")
        if ask(screen, ubuntu, "Repeat the Ubuntu password:", True, hint="repeat") != answers["ubuntuPassword"]:
            choose(screen, "The Ubuntu passwords did not match.", ["Try again"])
            continue
        method = choose(screen, ssh, ["Do not install OpenSSH", "Install - public key only",
                                      "Install - password login"])
        public_key = ask(screen, ssh, "OpenSSH public key (one line):", hint="ssh-key",
                         example="Starts with ssh-ed25519") if method == 1 else ""
        disk = hardware["disks"][choose(screen, disk_page, [
            f'{d["path"]}   {d["size"] / 1e9:.1f} GB   {d["model"] or ""}' for d in hardware["disks"]
        ])]
        summary = f'Erase {disk["path"]} and install Ubuntu?'
        if choose(screen, review + "   " + summary, ["Back", "Erase selected disk and install"]) == 0:
            continue
        answers.update(diskPath=disk["path"], diskSerial=disk["serial"], confirmErase=True)
        try:
            result = server.prepare_answers(answers, server.handoff.inventory())
            config = {"install-server": method != 0, "allow-pw": method == 2}
            if method == 1:
                if not re.fullmatch(r"ssh-ed25519 [A-Za-z0-9+/]+={0,2}(?: .*)?", public_key):
                    raise ValueError("An OpenSSH Ed25519 public key is required.")
                config["authorized-keys"] = [public_key]
            result["autoinstall"]["ssh"] = config
            server.handoff.write_private(output, result)
            frame(screen)
            put(screen, 3, "Installation settings saved.", curses.A_BOLD)
            put(screen, screen.getmaxyx()[0] - 3, CREDIT, curses.A_DIM)
            screen.refresh()
            return
        except (ValueError, KeyError) as error:
            choose(screen, "The installation settings require correction.",
                   textwrap.wrap(str(error), 65) + ["Start again"])


def common_style(screen):
    curses.start_color()
    curses.init_pair(1, curses.COLOR_WHITE, curses.COLOR_BLUE)
    curses.init_pair(2, curses.COLOR_BLACK, curses.COLOR_CYAN)
    screen.bkgd(" ", curses.color_pair(1))
    curses.curs_set(0)


def existing(screen, output):
    common_style(screen)
    title = "Install MeshCentral on this Ubuntu server"
    interfaces = server.handoff.inventory()["interfaces"]
    if not interfaces:
        choose(screen, "No physical or virtual Ethernet interface was found.", ["Exit"])
        return
    while True:
        interface = interfaces[choose(screen, title + " - Network interface", interfaces)]
        try:
            address = str(ipaddress.IPv4Address(ask(
                screen, title, "Static IPv4 address for MeshCentral:", hint="mesh-ip",
                example="Use a free address on the Ubuntu interface subnet."
            )))
            username = server.handoff.autoinstall.checked(
                ask(screen, title, "Administrator username:", hint="mesh-user", example="Example: admin"),
                r"[a-zA-Z][a-zA-Z0-9._-]{2,31}", "Enter a username of 3 to 32 characters.",
            )
            password = ask(screen, title, "Administrator password:", True,
                           hint="mesh-password", example="Use at least 12 characters.")
            if password != ask(screen, title, "Repeat the password:", True, hint="repeat"):
                raise ValueError("The passwords did not match.")
            digest = server.mesh_password_hash(password)
        except ValueError as error:
            choose(screen, str(error), ["Try again"])
            continue
        action = choose(screen, f"Install MeshCentral at https://{address} on {interface}?",
                        ["Change settings", "Install MeshCentral", "Exit"])
        if action == 0:
            continue
        if action == 1:
            server.handoff.write_private(output, {"interface": interface, "ipv4": address,
                                                  "username": username, "passwordHash": digest})
        return


def progress(screen, phase_file):
    common_style(screen)
    checkpoints = (
        ("Confirmed settings", None),
        ("Ubuntu deployment", "stage-extract"),
        ("Ubuntu configuration and packages", "stage-curthooks"),
        ("Installer files prepared for first boot", None),
    )
    log = Path("/var/log/installer/curtin-install.log")
    current = 0
    while True:
        phase = phase_file.read_text().strip() if phase_file.exists() else ""
        if log.exists():
            with log.open("rb") as handle:
                handle.seek(max(0, log.stat().st_size - 256 * 1024))
                recent = handle.read().decode("utf-8", "replace")
            for index, (_, marker) in enumerate(checkpoints):
                if marker and marker in recent:
                    current = max(current, index)
        if phase == "rebooting":
            current = len(checkpoints)
        frame(screen)
        height, _ = screen.getmaxyx()
        put(screen, 2, "MeshCentral Persian Edition", curses.A_BOLD)
        put(screen, 3, "INSTALLATION PROGRESS", curses.A_BOLD)
        for i, (name, _) in enumerate(checkpoints):
            state = "OK" if i < current else ">>" if i == current else "  "
            put(screen, 5 + i, f"[{state}]  {name}",
                curses.color_pair(2) if i == current else curses.A_NORMAL)
        blocks = 20 * current // len(checkpoints)
        put(screen, 10, "[" + "#" * blocks + "-" * (20 - blocks) + "]  "
            + f"{current}/{len(checkpoints)} checkpoints complete", curses.A_BOLD)
        if phase == "rebooting":
            note = "Ubuntu installed. MeshCentral will start automatically after reboot."
        elif phase == "failed":
            note = "Installation failed. Use Alt+F1 for the Ubuntu installer log."
        elif phase == "installing" and current == 0:
            note = "Preparing disk and installing Ubuntu..."
        else:
            note = "[ Installation running ]"
        put(screen, 12, note)
        put(screen, height - 3, CREDIT, curses.A_DIM)
        screen.refresh()
        time.sleep(2)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--output", type=Path)
    group.add_argument("--progress", type=Path)
    group.add_argument("--existing", type=Path)
    args = parser.parse_args()
    if any(path and path.exists() for path in (args.output, args.existing)):
        parser.error("Choose a fresh handoff output file.")
    if args.progress:
        curses.wrapper(progress, args.progress)
    elif args.existing:
        curses.wrapper(existing, args.existing)
    else:
        curses.wrapper(run, args.output)
