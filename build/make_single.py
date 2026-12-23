#!/usr/bin/env python3
"""Genera ForenseLab.html: un solo archivo con la web, la VM y el caso incrustados.

Uso: python3 build/make_single.py
Salida: ../ForenseLab.html (junto a site/)
"""
import base64
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
OUT = ROOT / "ForenseLab.html"

ASSETS = {
    "wasm": "assets/v86.wasm",
    "bios": "assets/seabios.bin",
    "vga_bios": "assets/vgabios.bin",
    "bzimage": "assets/vmlinuz-virt",
    "initrd": "assets/initrd.img",
}


def b64(rel):
    return base64.b64encode((SITE / rel).read_bytes()).decode("ascii")


def main():
    html = (SITE / "index.html").read_text(encoding="utf-8")
    css = (SITE / "style.css").read_text(encoding="utf-8")
    js = (SITE / "app.js").read_text(encoding="utf-8")
    libv86 = (SITE / "assets/libv86.js").read_text(encoding="utf-8")
    case = json.loads((SITE / "data/case.json").read_text(encoding="utf-8"))

    def inline_js(src):
        return src.replace("</script", "<\\/script")

    embed = {
        "case": case,
        "assets": {k: b64(v) for k, v in ASSETS.items()},
    }
    embed_js = "window.__FORENSE_EMBEDDED__=" + json.dumps(embed, separators=(",", ":")) + ";"

    html = html.replace('<link rel="stylesheet" href="style.css">', f"<style>\n{css}\n</style>")
    html = html.replace('<link rel="manifest" href="manifest.webmanifest">\n', "")
    html = html.replace(
        '<link rel="icon" type="image/png" sizes="192x192" href="icon-192.png">\n'
        '<link rel="apple-touch-icon" href="icon-192.png">\n',
        "",
    )
    html = html.replace(
        '<script src="assets/libv86.js"></script>',
        f"<script>\n{inline_js(libv86)}\n</script>",
    )
    html = html.replace(
        '<script src="app.js"></script>',
        f"<script>\n{inline_js(embed_js)}\n</script>\n<script>\n{inline_js(js)}\n</script>",
    )

    OUT.write_text(html, encoding="utf-8")
    print("single html:", OUT, f"{OUT.stat().st_size / 1024 / 1024:.1f} MB")


if __name__ == "__main__":
    main()
