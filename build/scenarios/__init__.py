"""Generadores de escenarios para las prácticas de ForenseLab.

Cada práctica de `site/data/practices/<id>.json` tiene aquí su módulo
`build/scenarios/<id>.py` con una función `build(rootfs)` que escribe dentro
del rootfs Alpine los archivos, logs y usuarios del caso, y devuelve la
verdad del terreno que la web usa para corregir:

    {"hashes": {...}, "answers": {...}}

La entrada es `build/make_scenario.py`, que por cada práctica extrae un
rootfs limpio del tarball, llama a `build()` y empaqueta el initramfs.
"""
import hashlib
import json
import shutil
import subprocess
import tarfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

BUILD = Path(__file__).resolve().parent.parent      # build/
ROOT = BUILD.parent                                 # raíz del repo
SITE = ROOT / "site"
TARBALL = BUILD / "minirootfs32.tar.gz"
WORK = BUILD / "work"                               # rootfs de trabajo (gitignored)

TZ = timezone(timedelta(hours=1))
DEFAULT_DATE = "2026-12-15"


# ------------------------------------------------------------------ logs ---

def ts(hms: str, date: str = DEFAULT_DATE, usec: int = 0) -> str:
    dt = datetime.strptime(f"{date} {hms}", "%Y-%m-%d %H:%M:%S").replace(tzinfo=TZ)
    return dt.strftime("%Y-%m-%dT%H:%M:%S") + f".{usec:06d}+01:00"


def log_line(host: str, hms: str, proc: str, msg: str,
             date: str = DEFAULT_DATE, usec: int = 0) -> str:
    """Una línea con el formato de los logs de rsyslog/syslog-ng."""
    return f"{ts(hms, date, usec)} {host} {proc}: {msg}"


# ----------------------------------------------------------------- files ---

def write(root: Path, rel: str, content, mode: int = 0o644) -> Path:
    """Escribe un fichero de texto dentro del rootfs creando directorios."""
    path = root / rel.lstrip("/")
    path.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(content, bytes):
        path.write_bytes(content)
    else:
        path.write_text(content, encoding="utf-8")
    path.chmod(mode)
    return path


def write_bin(root: Path, rel: str, data: bytes, mode: int = 0o644) -> Path:
    return write(root, rel, data, mode)


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def count_files(path: Path) -> int:
    """Ficheros regulares de un árbol (sin contar symlinks ni directorios)."""
    return sum(1 for p in path.rglob("*") if p.is_file() and not p.is_symlink())


def biggest_file(path: Path) -> tuple:
    """(ruta_absoluta_dentro_del_rootfs, bytes) del fichero más grande."""
    best = None
    for p in path.rglob("*"):
        if p.is_file() and not p.is_symlink():
            size = p.stat().st_size
            if best is None or size > best[1]:
                best = (str(p), size)
    if best is None:
        raise ValueError(f"no hay ficheros en {path}")
    return best


def tar_entries(path: Path) -> int:
    with tarfile.open(path, "r:gz") as tf:
        return len(tf.getmembers())


# --------------------------------------------------------------- rootfs ----

def extract_rootfs(dest: Path, fresh: bool = True) -> Path:
    """Extrae un rootfs limpio de Alpine desde el minirootfs oficial."""
    if fresh and dest.exists():
        shutil.rmtree(dest)
    if not dest.exists():
        if not TARBALL.exists():
            raise FileNotFoundError(
                f"No encuentro {TARBALL}: falta el rootfs de Alpine.")
        dest.mkdir(parents=True, exist_ok=True)
        subprocess.run(["tar", "-xzf", str(TARBALL), "-C", str(dest)], check=True)
    return dest


def add_users(root: Path, users) -> None:
    """Añade usuarios a passwd/shadow/group sin tocar los que ya existen."""
    passwd = (root / "etc/passwd").read_text().rstrip("\n").split("\n")
    shadow = (root / "etc/shadow").read_text().rstrip("\n").split("\n")
    group = (root / "etc/group").read_text().rstrip("\n").split("\n")
    for name, uid, gecos in users:
        if not any(p.startswith(name + ":") for p in passwd):
            passwd.append(f"{name}:x:{uid}:{uid}:{gecos}:/home/{name}:/bin/sh")
            shadow.append(f"{name}:!::0:::::")
    names = [n for n, _, _ in users]
    if not any(g.startswith("sudo:") for g in group):
        group.append("sudo:x:27:" + ",".join(names))
    write(root, "etc/passwd", "\n".join(passwd) + "\n")
    write(root, "etc/shadow", "\n".join(shadow) + "\n", 0o640)
    write(root, "etc/group", "\n".join(group) + "\n")


def write_profile(root: Path, user: str, host: str) -> None:
    write(root, f"home/{user}/.profile",
          "export PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin\n"
          f"export PS1='alumno@{host}:\\w\\$ '\n")


def write_init(root: Path, host: str, motd: str, pre: str = "") -> None:
    """`/init`: monta el sistema, arranca servicios y abre la consola serie."""
    write(root, "etc/motd", motd)
    write(root, "init", f"""#!/bin/sh
mount -t proc proc /proc
mount -t sysfs sysfs /sys
mount -t devtmpfs devtmpfs /dev 2>/dev/null
mkdir -p /dev/pts /tmp /run /var/run
mount -t devpts devpts /dev/pts 2>/dev/null
hostname {host} 2>/dev/null
ip link set lo up 2>/dev/null
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
export TERM=linux HOME=/home/alumno
{pre}cat /etc/motd > /dev/console
while true; do
    su - alumno < /dev/console > /dev/console 2>&1
    echo "" > /dev/console
    echo "Sesion cerrada. Volviendo a abrir consola..." > /dev/console
done
""", 0o755)


# --------------------------------------------------------------- initrd ----

def make_initrd(rootfs: Path, out: Path) -> int:
    out.parent.mkdir(parents=True, exist_ok=True)
    cmd = (f"cd {rootfs} && find . -print0 | "
           f"cpio --null -o -H newc --quiet -R 0:0 | gzip -9 > {out}")
    subprocess.run(["bash", "-c", cmd], check=True)
    return out.stat().st_size


def save_case(practice_id: str, truth: dict) -> Path:
    """Ground truth que la web carga desde data/cases/<id>.json."""
    dest = SITE / "data" / "cases"
    dest.mkdir(parents=True, exist_ok=True)
    path = dest / f"{practice_id}.json"
    path.write_text(json.dumps(truth, indent=2, ensure_ascii=False) + "\n",
                    encoding="utf-8")
    return path
