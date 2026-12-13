"""Copy a fresh Arduino build into flasher/firmware/ for the browser flasher.

In Arduino IDE use Sketch > Export Compiled Binary, then run:

    python tools/update_flasher.py <path to the sketch's build folder>

The build folder is the one that holds files like <sketch>.ino.bin and
<sketch>.ino.bootloader.bin (Arduino IDE 2 puts it in build/<board>/ next to the sketch).

It copies four files and bumps the manifest version so browsers don't reuse a cached copy:
    <sketch>.ino.bootloader.bin  -> flasher/firmware/bootloader.bin   (offset 0x0)
    <sketch>.ino.partitions.bin  -> flasher/firmware/partitions.bin   (offset 0x8000)
    boot_app0.bin                -> flasher/firmware/boot_app0.bin    (offset 0xe000)
    <sketch>.ino.bin             -> flasher/firmware/keychain.bin     (offset 0x10000)

Flashing these four parts instead of the 4 MB merged .bin is faster, and it keeps the
saved photo and settings when a keychain is updated.
"""

import glob
import json
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "flasher", "firmware")
MANIFEST = os.path.join(ROOT, "flasher", "manifest.json")


def find_one(folder, pattern, exclude=()):
    hits = [p for p in glob.glob(os.path.join(folder, pattern))
            if not any(os.path.basename(p).endswith(e) for e in exclude)]
    if len(hits) != 1:
        raise SystemExit("expected one %s in %s, found %d" % (pattern, folder, len(hits)))
    return hits[0]


def main():
    if len(sys.argv) != 2 or not os.path.isdir(sys.argv[1]):
        raise SystemExit("usage: python tools/update_flasher.py <arduino build folder>")
    src = sys.argv[1]
    files = {
        "bootloader.bin": find_one(src, "*.ino.bootloader.bin"),
        "partitions.bin": find_one(src, "*.ino.partitions.bin"),
        "boot_app0.bin": find_one(src, "boot_app0.bin"),
        "keychain.bin": find_one(src, "*.ino.bin"),
    }
    os.makedirs(OUT, exist_ok=True)
    for name, path in files.items():
        shutil.copyfile(path, os.path.join(OUT, name))
        print("copied %-30s -> flasher/firmware/%s" % (os.path.basename(path), name))

    with open(MANIFEST, "r", encoding="utf-8") as f:
        manifest = json.load(f)
    major, _, minor = str(manifest.get("version", "1.0")).partition(".")
    manifest["version"] = "%s.%d" % (major or "1", int(minor or 0) + 1)
    with open(MANIFEST, "w", encoding="utf-8", newline="\n") as f:
        json.dump(manifest, f, indent=2)
        f.write("\n")
    print("manifest version is now " + manifest["version"])


if __name__ == "__main__":
    main()
