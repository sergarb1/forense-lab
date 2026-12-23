"""Práctica linux-02: permisos, procesos y red.

Auditoría de un sistema recién montado: bit SUID, carpetas escribibles por
cualquiera, servicio escuchando y tarea programada. Todo se comprueba con
comandos reales (`find`, `ls -ld`, `netstat`, `cat`) dentro de la VM.
"""
import shutil
import stat

from scenarios import (add_users, write, write_init, write_profile)

ID = "linux-02"
HOST = "lab-linux-02"

SUID_PATH = "/usr/local/bin/ayuda"
PUBLICO = "/srv/publico"
AUDITORIA = "/usr/local/bin/auditoria.sh"
PUERTO = 8080

MOTD = """
========================================
 lab-linux-02 - Permisos y servicios
========================================
Sistema recien montado. Hay tres cosas raras:
  - un bit SUID que no deberia estar ahi
  - una carpeta escribible por cualquiera
  - algo escuchando en el puerto 8080

Comandos utiles:
  find / -perm -4000 2>/dev/null
  ls -ld /srv/publico
  netstat -tln
  ps
  cat /etc/crontabs/root
  ls -la /etc/clave_secreta.txt

En el movil, usa los botones de la web.
"""


def _suid_files(rootfs):
    found = []
    for p in rootfs.rglob("*"):
        try:
            mode = p.lstat().st_mode
        except OSError:
            continue
        if stat.S_ISREG(mode) and mode & 0o4000:
            found.append("/" + str(p.relative_to(rootfs)))
    return sorted(found)


def build(rootfs):
    add_users(rootfs, [("alumno", 1000, "Alumno")])
    write_profile(rootfs, "alumno", HOST)

    # --- 1. Bit SUID: copia de busybox fuera de las rutas del sistema ----
    dst = rootfs / SUID_PATH.lstrip("/")
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(rootfs / "bin/busybox", dst)
    dst.chmod(0o4755)

    # --- 2. Carpeta escribible por cualquiera ----------------------------
    publico = rootfs / PUBLICO.lstrip("/")
    publico.mkdir(parents=True, exist_ok=True)
    publico.chmod(0o777)
    write(rootfs, f"{PUBLICO}/aviso.txt", "Escribir aqui es responsabilidad tuya.\n")

    # --- Fichero sensible: solo root -------------------------------------
    write(rootfs, "etc/clave_secreta.txt",
          "token=9f2c-rotatorio-2026\n", 0o600)

    # --- 4. Tarea programada (legible para el alumno, como en un lab) ----
    (rootfs / "etc/crontabs").chmod(0o755)
    write(rootfs, "etc/crontabs/root",
          "# Auditoria de permisos del sistema\n"
          f"* * * * * {AUDITORIA} >> /var/log/auditoria.log 2>&1\n", 0o644)
    write(rootfs, AUDITORIA.lstrip("/"),
          "#!/bin/sh\n"
          "echo \"$(date) revisando permisos\"\n", 0o755)

    # --- 3. Algo escuchando en el puerto 8080 ----------------------------
    # Alpine no trae httpd en su busybox; nc sí. Queda a la vista en
    # `netstat -tln` y en `ps` para el alumno.
    write_init(rootfs, HOST, MOTD, pre=f"nc -l -p {PUERTO} &\n")

    # ---- Ground truth calculado de lo construido arriba -----------------
    suid = _suid_files(rootfs)
    if suid != [SUID_PATH]:
        raise SystemExit(f"SUID inesperado en {ID}: {suid} (esperaba {[SUID_PATH]})")

    return {
        "id": ID,
        "hashes": {},
        "answers": {
            "permisos": {
                "suid": SUID_PATH,
                "publico": "777",
                "secreta_owner": "root",
                "secreta_perms": "600",
            },
            "servicio": {"puerto": PUERTO, "proceso": "nc"},
            "cron": {"comando": AUDITORIA},
        },
    }
