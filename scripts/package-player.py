"""Build the two GitHub player downloads and SHA256SUMS in a new directory.

Usage after building dist: python3 scripts/package-player.py <output-directory>
"""
import argparse
import gzip
import hashlib
import io
import json
from pathlib import Path
import re
import tarfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def player_files(package):
    # Use explicit files only. Never walk a checkout, follow links or copy local
    # build settings, lifecycle scripts or development dependencies.
    required = {
        "LICENSE", "README.md", "README_ZH.md", "avatars/gavin-happy.png",
        "demo/index.html", "demo/demo.js", "tests/regression.html",
        "docs/brand-artwork.md", "docs/migration-v2.md", "docs/vido-avatar.png",
        "docs/media/vido-motion.mp4", "docs/media/vido-motion.jpg", "docs/media/vido-frames.jpg",
        "dist/vido.js", "dist/vido.cjs", "dist/vido.min.js", "dist/vido.d.ts",
        "dist/vido.css", "dist/vido.min.css",
    }
    if sorted(package["files"]) != sorted(required):
        raise ValueError("Check the player download manifest against package.json")
    entries = {}
    for name in package["files"]:
        path = ROOT / name
        if path.resolve() != path or not path.is_file():
            raise ValueError(f"Expected a regular player file: {name}")
        entries[name] = path.read_bytes()
    if entries["dist/vido.css"] != entries["dist/vido.min.css"]:
        raise ValueError("The legacy CSS alias must match vido.css")
    fields = ("name", "version", "description", "type", "main", "module", "types",
              "exports", "sideEffects", "repository", "license", "bugs", "homepage")
    metadata = {field: package[field] for field in fields}
    entries["package.json"] = (json.dumps(metadata, indent=2) + "\n").encode()
    for entry in ("main", "module", "types"):
        if package[entry] not in entries:
            raise ValueError(f"Missing package entry: {entry}")
    banner = f"/*! Vido {package['version']} | MIT License */".encode()
    for name, data in entries.items():
        if name.startswith("dist/") and not name.endswith(".d.ts") and not data.startswith(banner):
            raise ValueError(f"Rebuild {name} before packaging")
    return entries


def build(output):
    package = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    version = package["version"]
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError("Expected a stable player version")
    files = player_files(package)
    output.mkdir(parents=True, exist_ok=False)
    stem = f"vido-{version}"
    browser = output / f"{stem}.zip"
    module = output / f"{stem}.tgz"

    # Both formats carry the same payload. Normalize dates, permissions, owner
    # and gzip headers so paths and timestamps on the build host stay private.
    with zipfile.ZipFile(browser, "x") as archive:
        for name, data in sorted(files.items()):
            item = zipfile.ZipInfo(f"{stem}/{name}")
            item.create_system = 3
            item.external_attr = 0o100644 << 16
            archive.writestr(item, data, compress_type=zipfile.ZIP_DEFLATED)
    with module.open("xb") as dest, gzip.GzipFile(filename="", fileobj=dest, mode="wb", mtime=0) as stream:
        with tarfile.open(fileobj=stream, mode="w", format=tarfile.USTAR_FORMAT) as archive:
            for name, data in sorted(files.items()):
                item = tarfile.TarInfo(f"package/{name}")
                item.size = len(data)
                archive.addfile(item, io.BytesIO(data))

    checksums = "".join(f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}\n"
                        for path in (browser, module))
    (output / "SHA256SUMS").write_bytes(checksums.encode("ascii"))
    print(checksums, end="")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    build(parser.parse_args().output)
