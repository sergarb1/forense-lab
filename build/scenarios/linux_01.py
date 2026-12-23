"""Práctica linux-01: archivos, tipos y búsqueda en la terminal.

El alumno practica `ls`, `find`, `wc`, `grep`, `du` y `tar` sobre un árbol de
ficheros real dentro de la VM. Las respuestas se calculan solas a partir de
lo que se construye aquí, así que el árbol y el ground truth nunca se
desincronizan.
"""
import io
import tarfile

from scenarios import (add_users, biggest_file, count_files, tar_entries,
                       write, write_init, write_profile)

ID = "linux-01"
HOST = "lab-linux-01"

CLAVE = "v86-alpine-2026"

# Ficheros que van DENTRO de respaldo.tar.gz
TAR_CONTENTS = [
    ("notas.txt", "Respaldo de las notas del proyecto.\n"),
    ("informe.md", "# Informe de migracion\n\nPendiente de revision.\n"),
    ("datos.csv", "id,nombre,valor\n"),
    ("clave.txt", f"clave={CLAVE}\n"),
]

MOTD = """
========================================
 lab-linux-01 - Practica de Linux
========================================
Arbol de trabajo: /srv/proyecto
Configuracion:    /etc/proyecto.conf

Comandos utiles:
  ls -la /srv/proyecto
  find /srv/proyecto -type f
  ls -laS /srv/proyecto
  cat /etc/proyecto.conf
  tar -tzf /srv/proyecto/respaldo.tar.gz
  wc -l /srv/proyecto/notas.txt

En el movil, usa los botones de la web.
"""


def _csv() -> str:
    """CSV grande: el fichero más grande del árbol (≈20 kB)."""
    rows = ["id,nombre,valor,nota"]
    i = 0
    while sum(len(r) + 1 for r in rows) < 20000:
        rows.append(f"{i:05d},registro-{i:05d},{(i * 37) % 9973:04d},ok")
        i += 1
    return "\n".join(rows) + "\n"


def _make_tarball(dest) -> None:
    with tarfile.open(dest, "w:gz") as tf:
        for name, data in TAR_CONTENTS:
            raw = data.encode("utf-8")
            info = tarfile.TarInfo(name=f"respaldo/{name}")
            info.size = len(raw)
            info.mode = 0o644
            tf.addfile(info, io.BytesIO(raw))


def build(rootfs):
    write(rootfs, "etc/proyecto.conf",
          "# Configuracion del proyecto de migracion\n"
          f"clave={CLAVE}\n"
          "puerto=8080\n"
          "entorno=produccion\n"
          "responsable=ana.gomez\n")

    write(rootfs, "srv/proyecto/notas.txt",
          "Notas de la practica\n"
          "====================\n\n"
          "1. Localizar los archivos con find.\n"
          "2. Medirlos con ls -la o du.\n"
          "3. Buscar dentro de los comprimidos con tar.\n")

    write(rootfs, "srv/proyecto/informe.md",
          "# Informe de migracion\n\n"
          + "\n".join(f"## Apartado {n}\n\nTexto de relleno del informe "
                      f"numero {n}, usado para que el documento crezca y el "
                      "alumno tenga que ordenar por tamano.\n"
                      for n in range(1, 26)))

    write(rootfs, "srv/proyecto/datos.csv", _csv())

    write(rootfs, "srv/proyecto/bin/utilidad.sh",
          "#!/bin/sh\n"
          "# Utilidad de apoyo: imprime el resumen del proyecto\n"
          "echo \"proyecto: migracion\"\n"
          "echo \"ficheros: $(find /srv/proyecto -type f | wc -l)\"\n", 0o755)

    _make_tarball(rootfs / "srv/proyecto/respaldo.tar.gz")

    # Symlink: no cuenta como fichero regular
    link = rootfs / "srv/proyecto/enlazar"
    link.symlink_to("notas.txt")

    add_users(rootfs, [("alumno", 1000, "Alumno")])
    write_profile(rootfs, "alumno", HOST)
    write_init(rootfs, HOST, MOTD)

    # ---- Ground truth calculado de lo construido arriba ----------------
    tree = rootfs / "srv/proyecto"
    big_rel, big_size = biggest_file(tree)
    truth = {
        "id": ID,
        "hashes": {},
        "answers": {
            "arbol": {
                "ficheros": count_files(tree),
                "mayor_ruta": big_rel.replace(str(rootfs), ""),
                "mayor_bytes": big_size,
                "tar_ficheros": tar_entries(rootfs / "srv/proyecto/respaldo.tar.gz"),
            },
            "config": {"clave": CLAVE},
        },
    }
    return truth
