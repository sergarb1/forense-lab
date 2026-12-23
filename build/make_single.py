#!/usr/bin/env python3
"""Genera ForenseLab.html: un solo archivo con todas las prácticas dentro.

Incrusta la web, el emulador, el kernel, el initramfs de cada práctica y los
datos de sus casos, así que funciona desde file:// y sin conexión.

Uso:  python3 build/make_single.py
Salida: ForenseLab.html (junto a site/), ~26 MB con tres prácticas.
"""
import base64
import json
import re
import sys
from pathlib import Path

BUILD = Path(__file__).resolve().parent
ROOT = BUILD.parent
SITE = ROOT / "site"
OUT = ROOT / "ForenseLab.html"

# Comunes a todas las prácticas; el initramfs es el que cambia.
ASSETS = {
    "wasm": "assets/v86.wasm",
    "bios": "assets/seabios.bin",
    "vga_bios": "assets/vgabios.bin",
    "bzimage": "assets/vmlinuz-virt",
}

# Los datos van en el primer <script> para que estén disponibles cuando se
# ejecuten los módulos (leen window.__FORENSE_EMBEDDED__ al cargarse).
ANCHOR = '<script src="assets/libv86.js"></script>'


def b64(rel: str) -> str:
    return base64.b64encode((SITE / rel).read_bytes()).decode("ascii")


def load_practices():
    catalog = json.loads((SITE / "data/catalog.json").read_text(encoding="utf-8"))
    practices = {}
    for pid in catalog["practices"]:
        practice = json.loads((SITE / f"data/practices/{pid}.json").read_text(encoding="utf-8"))
        case = json.loads((SITE / f"data/cases/{pid}.json").read_text(encoding="utf-8"))
        practices[pid] = {"practice": practice, "case": case}
    return catalog, practices


def main():
    missing = [p for p in ("js/app.js", "data/catalog.json")
               if not (SITE / p).exists()]
    if missing:
        sys.exit(f"Faltan ficheros en site/: {', '.join(missing)}")

    catalog, practices = load_practices()
    initrds = {pid: b64(f"assets/initrd-{pid}.img") for pid in catalog["practices"]}

    embed = {
        "catalog": catalog,
        "practices": practices,
        "assets": dict({k: b64(v) for k, v in ASSETS.items()}, initrds=initrds),
    }
    raw = json.dumps(embed, separators=(",", ":")).replace("</script", "<\\/script")
    embed_js = "window.__FORENSE_EMBEDDED__=" + raw + ";"

    html = (SITE / "index.html").read_text(encoding="utf-8")
    css = (SITE / "style.css").read_text(encoding="utf-8")

    html = html.replace('<link rel="stylesheet" href="style.css">',
                        f"<style>\n{css}\n</style>")
    html = html.replace('<link rel="manifest" href="manifest.webmanifest">\n', "")
    html = html.replace('<link rel="icon" type="image/png" sizes="192x192" href="icon-192.png">\n'
                        '<link rel="apple-touch-icon" href="icon-192.png">\n', "")

    if ANCHOR not in html:
        sys.exit("No encuentro el ancla de libv86 en index.html: ¿ha cambiado?")
    html = html.replace(ANCHOR, f"<script>\n{embed_js}\n</script>\n{ANCHOR}", 1)

    def inline(match):
        src = match.group(1)
        code = (SITE / src).read_text(encoding="utf-8")
        return "<script>\n" + code.replace("</script", "<\\/script") + "\n</script>"

    html, n = re.subn(r'<script src="([^"]+)"></script>', inline, html)

    OUT.write_text(html, encoding="utf-8")
    print(f"single html: {OUT} · {OUT.stat().st_size / 1024 / 1024:.1f} MB"
          f" · {len(catalog['practices'])} prácticas · {n} scripts incrustados")


if __name__ == "__main__":
    main()
