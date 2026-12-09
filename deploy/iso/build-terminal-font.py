"""Build a Linux console font and pre-rendered Persian input hints."""

import argparse
import json
from pathlib import Path
import struct

import arabic_reshaper
from bidi.algorithm import get_display
from PIL import Image, ImageDraw, ImageFont


LABELS = {
    "mesh-ip": "آدرس ثابت کانتینر را وارد کنید",
    "mesh-user": "نام کاربری مدیر را وارد کنید",
    "mesh-password": "گذرواژه مدیر را وارد کنید",
    "repeat": "گذرواژه را دوباره وارد کنید",
    "hostCidr": "آدرس و پیشوند میزبان را وارد کنید",
    "gateway": "آدرس دروازه شبکه را وارد کنید",
    "dns": "آدرس سرور نام را وارد کنید",
    "hostname": "نام میزبان را وارد کنید",
    "ubuntu-user": "نام کاربری اوبونتو را وارد کنید",
    "ubuntu-password": "گذرواژه اوبونتو را وارد کنید",
    "ssh-key": "کلید عمومی را در یک خط وارد کنید",
}


def bitmap(image):
    rows = bytearray()
    for y in range(16):
        byte = 0
        for x in range(8):
            byte = (byte << 1) | (image.getpixel((x, y)) >= 104)
        rows.append(byte)
    return bytes(rows)


def build(font_path, directory):
    latin = ImageFont.truetype(font_path, 13)
    persian = ImageFont.truetype(font_path, 14)
    glyphs = [bytes(16)] * 128
    labels = {}
    for code in range(32, 127):
        canvas = Image.new("L", (8, 16))
        draw = ImageDraw.Draw(canvas)
        char = chr(code)
        left, _, right, _ = draw.textbbox((0, 0), char, font=latin, anchor="ls")
        draw.text(((8 - right + left) // 2 - left, 12), char, font=latin, fill=255, anchor="ls")
        glyphs[code] = bitmap(canvas)

    tiles = {}
    for key, label in LABELS.items():
        shaped = get_display(arabic_reshaper.reshape(label))
        left, top, right, bottom = persian.getbbox(shaped, anchor="ls")
        width = ((right - left + 9) // 8) * 8
        canvas = Image.new("L", (width, 16))
        baseline = (16 - (bottom - top)) // 2 - top
        ImageDraw.Draw(canvas).text((1 - left, baseline), shaped, font=persian, fill=255, anchor="ls")
        output = []
        for x in range(0, width, 8):
            tile = bitmap(canvas.crop((x, 0, x + 8, 16)))
            if tile not in tiles:
                tiles[tile] = len(glyphs)
                glyphs.append(tile)
            output.append(chr(0xE000 + tiles[tile] - 128))
        labels[key] = "".join(output)

    if len(glyphs) > 512:
        raise ValueError("Persian hints exceed the console font capacity.")
    count = len(glyphs)
    glyphs.extend([bytes(16)] * (512 - count))
    mapping = bytearray()
    for code in range(512):
        if 32 <= code < 127:
            mapping.extend(struct.pack("<H", code))
        elif 128 <= code < count:
            mapping.extend(struct.pack("<H", 0xE000 + code - 128))
        mapping.extend(b"\xff\xff")
    (directory / "terminal-persian.psf").write_bytes(b"\x36\x04\x03\x10" + b"".join(glyphs) + mapping)
    (directory / "terminal-hints.json").write_text(json.dumps(labels, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("font", type=Path)
    parser.add_argument("output", type=Path)
    options = parser.parse_args()
    build(options.font, options.output)
