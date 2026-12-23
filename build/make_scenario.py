#!/usr/bin/env python3
"""Genera los escenarios de las prácticas: initramfs + ground truth.

Por cada práctica extrae un rootfs limpio de Alpine, ejecuta su generador
`build/scenarios/<id>.py`, empaqueta el initramfs en `site/assets/` y guarda
la verdad del terreno en `site/data/cases/<id>.json`.

Uso:
    python3 build/make_scenario.py            # todas las prácticas
    python3 build/make_scenario.py linux-01   # solo una
"""
import importlib
import sys
import time
from pathlib import Path

BUILD = Path(__file__).resolve().parent
sys.path.insert(0, str(BUILD))

from scenarios import SITE, WORK, extract_rootfs, make_initrd, save_case  # noqa: E402


def discover():
    """Todos los módulos de build/scenarios/ → (id, nombre_de_módulo)."""
    found = []
    for path in sorted(BUILD.glob("scenarios/*.py")):
        if path.name == "__init__.py":
            continue
        found.append((path.stem.replace("_", "-"), path.stem))
    return found


def build_one(practice_id: str, module_name: str) -> None:
    started = time.time()
    mod = importlib.import_module(f"scenarios.{module_name}")
    if mod.ID != practice_id:
        raise SystemExit(f"{module_name}.ID = {mod.ID!r}, esperaba {practice_id!r}")

    rootfs = WORK / practice_id / "rootfs"
    extract_rootfs(rootfs, fresh=True)
    truth = mod.build(rootfs)

    initrd = SITE / "assets" / f"initrd-{practice_id}.img"
    size = make_initrd(rootfs, initrd)
    case = save_case(practice_id, truth)

    print(f"  {practice_id:<12} initrd {size / 1024 / 1024:5.1f} MB"
          f"  ·  {case.name}"
          f"  ·  {time.time() - started:4.1f}s")


def main(argv) -> None:
    all_practices = discover()
    if not argv:
        wanted = all_practices
    else:
        known = dict(all_practices)
        unknown = [a for a in argv if a not in known]
        if unknown:
            raise SystemExit(f"Práctica desconocida: {', '.join(unknown)}\n"
                             f"Disponibles: {', '.join(known)}")
        wanted = [(a, known[a]) for a in argv]

    print(f"Generando {len(wanted)} práctica(s)…")
    for practice_id, module_name in wanted:
        build_one(practice_id, module_name)
    print("Listo. Después: python3 build/gen_sw.py && python3 build/make_single.py")


if __name__ == "__main__":
    main(sys.argv[1:])
