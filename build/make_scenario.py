#!/usr/bin/env python3
"""Genera el caso forense dentro del rootfs Alpine y crea el initramfs para v86.

Los logs son un caso preparado y coherente (no se generan al arrancar la VM).
El alumno los investiga con comandos reales (grep, awk, sha256sum...) en un
Linux real que corre en el navegador.
"""
import hashlib
import os
import stat
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

BUILD = Path(__file__).resolve().parent
ROOT = BUILD / "rootfs"
SITE = BUILD.parent / "site"
TARBALL = BUILD / "minirootfs32.tar.gz"

TZ = timezone(timedelta(hours=1))


def ensure_rootfs():
    """Extrae el rootfs de Alpine si no existe (repo limpio tras clonar)."""
    if (ROOT / "bin/busybox").exists():
        return
    if not TARBALL.exists():
        sys.exit(f"No encuentro {TARBALL} ni {ROOT}: falta el rootfs de Alpine.")
    print("Extrayendo rootfs desde", TARBALL, "…")
    ROOT.mkdir(parents=True, exist_ok=True)
    subprocess.run(["tar", "-xzf", str(TARBALL), "-C", str(ROOT)], check=True)


def ts(hms: str, date: str = "2026-12-15", usec: int = 0) -> str:
    dt = datetime.strptime(f"{date} {hms}", "%Y-%m-%d %H:%M:%S").replace(tzinfo=TZ)
    return dt.strftime("%Y-%m-%dT%H:%M:%S") + f".{usec:06d}+01:00"


def auth_line(hms, proc, msg, date="2026-12-15", usec=0):
    return f"{ts(hms, date, usec)} srv-prod-01 {proc}: {msg}"


def sys_line(hms, proc, msg, date="2026-12-15", usec=0):
    return f"{ts(hms, date, usec)} srv-prod-01 {proc}: {msg}"


def write(path: Path, content, mode=0o644):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content)
    os.chmod(path, mode)


def build_logs():
    auth = []
    sysl = []

    # ---- Ruido de días anteriores -------------------------------------
    for day in ("2026-12-13", "2026-12-14"):
        auth.append(auth_line("08:41:12", "sshd[612]", "Accepted publickey for ana.gomez from 192.168.56.102 port 44120 ssh2", day))
        auth.append(auth_line("08:41:12", "sshd[612]", "pam_unix(sshd:session): session opened for user ana.gomez(uid=1000) by (uid=0)", day))
        auth.append(auth_line("08:43:05", "sudo", " ana.gomez : TTY=pts/0 ; PWD=/home/ana.gomez ; USER=root ; COMMAND=/usr/bin/apt update", day))
        auth.append(auth_line("09:12:44", "sshd[734]", "Failed password for invalid user admin from 203.0.113.77 port 50911 ssh2", day))
        auth.append(auth_line("09:12:46", "sshd[734]", "Disconnected from invalid user admin 203.0.113.77 port 50911 [preauth]", day))
        auth.append(auth_line("08:41:30", "CRON[620]", "pam_unix(cron:session): session opened for user root(uid=0) by (uid=0)", day))
        auth.append(auth_line("08:41:30", "CRON[620]", "pam_unix(cron:session): session closed for user root", day))
        sysl.append(sys_line("08:40:02", "systemd[1]", "Startup finished in 2.184s (kernel) + 3.902s (userspace) = 6.086s.", day))
        sysl.append(sys_line("08:45:00", "CRON[621]", "(root) CMD (run-parts /etc/cron.hourly)", day))
        sysl.append(sys_line("09:30:00", "systemd[1]", "Started Session 4 of user ana.gomez.", day))

    # ---- Arranque inicial del día del caso ------------------------------
    sysl.append(sys_line("08:58:40", "kernel", "Linux version 6.6.0-45-generic (buildd@lcy02-amd64-045) #45-Ubuntu SMP"))
    sysl.append(sys_line("08:58:43", "systemd[1]", "Startup finished in 2.341s (kernel) + 4.126s (userspace) = 6.467s."))
    auth.append(auth_line("08:58:44", "systemd-logind[498]", "New seat seat0."))

    # ================= INCIDENTE 1: borrado ==============================
    auth.append(auth_line("10:12:05", "sshd[1873]", "Accepted password for carlos.ruiz from 192.168.56.101 port 52344 ssh2", usec=118200))
    auth.append(auth_line("10:12:05", "sshd[1873]", "pam_unix(sshd:session): session opened for user carlos.ruiz(uid=1001) by (uid=0)", usec=305100))
    sysl.append(sys_line("10:12:05", "systemd-logind[498]", "New session 12 of user carlos.ruiz."))
    sysl.append(sys_line("10:12:05", "systemd[1]", "Started Session 12 of user carlos.ruiz."))
    auth.append(auth_line("10:12:41", "sudo", " carlos.ruiz : TTY=pts/0 ; PWD=/home/carlos.ruiz ; USER=root ; COMMAND=/usr/bin/ls -la /opt/datos_criticos", usec=220400))
    auth.append(auth_line("10:13:02", "sudo", " carlos.ruiz : TTY=pts/0 ; PWD=/opt/datos_criticos ; USER=root ; COMMAND=/usr/bin/ls -la /opt/datos_criticos/NoBorrar", usec=410900))
    auth.append(auth_line("10:14:37", "sudo", " carlos.ruiz : TTY=pts/0 ; PWD=/opt/datos_criticos ; USER=root ; COMMAND=/usr/bin/rm -rf /opt/datos_criticos/NoBorrar", usec=482113))
    sysl.append(sys_line("10:14:38", "systemd[1]", "session-12.scope: Deactivated successfully."))
    auth.append(auth_line("10:15:01", "sshd[1873]", "pam_unix(sshd:session): session closed for user carlos.ruiz", usec=184500))
    auth.append(auth_line("10:15:01", "sshd[1873]", "Disconnected from user carlos.ruiz 192.168.56.101 port 52344", usec=185900))
    sysl.append(sys_line("10:15:01", "systemd-logind[498]", "Session 12 logged out. Waiting for processes to exit."))
    # ruido del día
    auth.append(auth_line("10:31:10", "sshd[2011]", "Failed password for invalid user ubuntu from 198.51.100.23 port 40312 ssh2"))
    auth.append(auth_line("10:31:13", "sshd[2011]", "Disconnected from invalid user ubuntu 198.51.100.23 port 40312 [preauth]"))
    sysl.append(sys_line("10:45:00", "CRON[2030]", "(root) CMD (run-parts /etc/cron.hourly)"))
    auth.append(auth_line("11:20:00", "sshd[2240]", "Accepted publickey for ana.gomez from 192.168.56.102 port 44802 ssh2"))
    auth.append(auth_line("11:20:00", "sshd[2240]", "pam_unix(sshd:session): session opened for user ana.gomez(uid=1000) by (uid=0)"))
    auth.append(auth_line("11:24:17", "sudo", " ana.gomez : TTY=pts/0 ; PWD=/home/ana.gomez ; USER=root ; COMMAND=/usr/bin/systemctl status nginx"))
    auth.append(auth_line("11:25:02", "sshd[2240]", "pam_unix(sshd:session): session closed for user ana.gomez"))
    sysl.append(sys_line("11:20:00", "systemd-logind[498]", "New session 14 of user ana.gomez."))

    # ================= CORTE ABRUPTO 1 (david.lopez) =====================
    auth.append(auth_line("12:20:11", "sshd[2610]", "Accepted password for david.lopez from 192.168.56.103 port 51422 ssh2", usec=992400))
    auth.append(auth_line("12:20:11", "sshd[2610]", "pam_unix(sshd:session): session opened for user david.lopez(uid=1002) by (uid=0)", usec=118800))
    sysl.append(sys_line("12:20:11", "systemd-logind[498]", "New session 17 of user david.lopez."))
    sysl.append(sys_line("12:20:11", "systemd[1]", "Started Session 17 of user david.lopez."))
    auth.append(auth_line("12:23:40", "sudo", " david.lopez : TTY=pts/0 ; PWD=/home/david.lopez ; USER=root ; COMMAND=/usr/bin/systemctl restart ssh", usec=771000))
    sysl.append(sys_line("12:23:40", "systemd[1]", "Started OpenBSD Secure Shell server."))
    sysl.append(sys_line("12:26:44", "systemd[1]", "session-17.scope: Successfully killed process cgroup session-17.scope."))
    sysl.append(sys_line("12:26:45", "kernel", "audit: type=1400 audit(1797314805.000:412): apparmor=\"DENIED\" operation=\"open\" profile=\"/usr/sbin/sshd\" name=\"/etc/shadow\" pid=2690 comm=\"sshd\""))
    # (sin líneas de shutdown ni de sesión cerrada: corte abrupto)
    sysl.append(sys_line("12:31:02", "kernel", "Linux version 6.6.0-45-generic (buildd@lcy02-amd64-045) #45-Ubuntu SMP"))
    sysl.append(sys_line("12:31:05", "systemd[1]", "Startup finished in 1.912s (kernel) + 3.870s (userspace) = 5.782s."))
    auth.append(auth_line("12:31:05", "systemd-logind[502]", "New seat seat0."))
    auth.append(auth_line("12:31:05", "systemd-logind[502]", "Session 17 logged out. Waiting for processes to exit."))
    sysl.append(sys_line("12:34:01", "sshd[1612]", "Server listening on 0.0.0.0 port 22."))

    # ================= APAGADO LIMPIO (ana.gomez) ========================
    auth.append(auth_line("12:35:10", "sshd[1705]", "Accepted publickey for ana.gomez from 192.168.56.102 port 45120 ssh2", usec=441000))
    auth.append(auth_line("12:35:10", "sshd[1705]", "pam_unix(sshd:session): session opened for user ana.gomez(uid=1000) by (uid=0)", usec=552200))
    sysl.append(sys_line("12:35:10", "systemd-logind[502]", "New session 1 of user ana.gomez."))
    auth.append(auth_line("12:37:55", "sudo", " ana.gomez : TTY=pts/0 ; PWD=/home/ana.gomez ; USER=root ; COMMAND=/usr/bin/systemctl status ssh", usec=120300))
    auth.append(auth_line("12:38:22", "sudo", " ana.gomez : TTY=pts/0 ; PWD=/home/ana.gomez ; USER=root ; COMMAND=/usr/bin/systemctl reboot", usec=338900))
    auth.append(auth_line("12:38:22", "sshd[1705]", "pam_unix(sshd:session): session closed for user ana.gomez", usec=911000))
    sysl.append(sys_line("12:38:22", "systemd-logind[502]", "The system will reboot now!", usec=701400))
    sysl.append(sys_line("12:38:22", "systemd[1]", "Stopping ssh.service - OpenBSD Secure Shell server..."))
    sysl.append(sys_line("12:38:23", "systemd[1]", "Shutting down.", usec=12000))
    sysl.append(sys_line("12:38:23", "systemd-shutdown[1]", "Syncing filesystems and block devices.", usec=51000))
    sysl.append(sys_line("12:38:23", "systemd-shutdown[1]", "Sending SIGTERM to remaining processes...", usec=88000))
    sysl.append(sys_line("12:38:24", "systemd-shutdown[1]", "Rebooting.", usec=310000))

    # Tras reboot limpio
    sysl.append(sys_line("12:40:05", "kernel", "Linux version 6.6.0-45-generic (buildd@lcy02-amd64-045) #45-Ubuntu SMP"))
    sysl.append(sys_line("12:40:08", "systemd[1]", "Startup finished in 2.010s (kernel) + 3.744s (userspace) = 5.754s."))
    auth.append(auth_line("12:40:08", "systemd-logind[501]", "New seat seat0."))

    # ================= CORTE ABRUPTO 2 (elena.martinez) ==================
    auth.append(auth_line("12:42:30", "sshd[1780]", "Accepted password for elena.martinez from 192.168.56.104 port 53980 ssh2", usec=227100))
    auth.append(auth_line("12:42:30", "sshd[1780]", "pam_unix(sshd:session): session opened for user elena.martinez(uid=1003) by (uid=0)", usec=348000))
    sysl.append(sys_line("12:42:30", "systemd-logind[501]", "New session 2 of user elena.martinez."))
    sysl.append(sys_line("12:42:30", "systemd[1]", "Started Session 2 of user elena.martinez."))
    auth.append(auth_line("12:44:02", "sudo", " elena.martinez : TTY=pts/0 ; PWD=/home/elena.martinez ; USER=root ; COMMAND=/usr/bin/systemctl status docker", usec=562000))
    sysl.append(sys_line("12:44:02", "systemd[1]", "docker.service: Scheduled restart job, restart counter is at 1."))
    sysl.append(sys_line("12:47:19", "kernel", "docker0: port 1(veth9a1c2e) entered disabled state"))
    # (sin shutdown ni sesión cerrada: corte abrupto)
    sysl.append(sys_line("12:50:11", "kernel", "Linux version 6.6.0-45-generic (buildd@lcy02-amd64-045) #45-Ubuntu SMP"))
    sysl.append(sys_line("12:50:14", "systemd[1]", "Startup finished in 1.890s (kernel) + 3.930s (userspace) = 5.820s."))
    auth.append(auth_line("12:50:14", "systemd-logind[505]", "New seat seat0."))
    auth.append(auth_line("12:50:14", "systemd-logind[505]", "Session 2 logged out. Waiting for processes to exit."))
    sysl.append(sys_line("12:52:00", "sshd[1620]", "Server listening on 0.0.0.0 port 22."))

    write(ROOT / "var/log/auth.log", "\n".join(auth) + "\n", 0o644)
    write(ROOT / "var/log/syslog", "\n".join(sysl) + "\n", 0o644)

    # ---- Historiales .bash_history --------------------------------------
    histories = {
        "carlos.ruiz": """df -h
uptime
ls -la /opt/datos_criticos
ls -lh NoBorrar
sudo ls -la /opt/datos_criticos/NoBorrar
sudo rm -rf /opt/datos_criticos/NoBorrar
ls -la /opt/datos_criticos
exit
""",
        "ana.gomez": """uptime
df -h
free -h
sudo systemctl status nginx
sudo systemctl status ssh
sudo systemctl reboot
""",
        "david.lopez": """systemctl status ssh
sudo systemctl restart ssh
uptime
""",
        "elena.martinez": """free -h
docker ps
sudo systemctl status docker
uptime
""",
        "alumno": """ls -la
whoami
cat /etc/hostname
""",
    }
    for user, content in histories.items():
        write(ROOT / f"home/{user}/.bash_history", content, 0o644)
        write(ROOT / f"home/{user}/.profile", "export PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin\nexport PS1='alumno@srv-prod-01:\\w\\$ '\n", 0o644)

    # Usuarios en passwd/shadow/group
    passwd = (ROOT / "etc/passwd").read_text().rstrip("\n").split("\n")
    shadow = (ROOT / "etc/shadow").read_text().rstrip("\n").split("\n")
    group = (ROOT / "etc/group").read_text().rstrip("\n").split("\n")
    users = [
        ("alumno", 1000, "Alumno"),
        ("ana.gomez", 1000, "Ana Gomez"),
        ("carlos.ruiz", 1001, "Carlos Ruiz"),
        ("david.lopez", 1002, "David Lopez"),
        ("elena.martinez", 1003, "Elena Martinez"),
    ]
    for name, uid, gecos in users:
        if not any(p.startswith(name + ":") for p in passwd):
            passwd.append(f"{name}:x:{uid}:{uid}:{gecos}:/home/{name}:/bin/sh")
            shadow.append(f"{name}:!::0:::::")
    if not any(g.startswith("sudo:") for g in group):
        group.append("sudo:x:27:ana.gomez,carlos.ruiz,david.lopez,elena.martinez")
    write(ROOT / "etc/passwd", "\n".join(passwd) + "\n")
    write(ROOT / "etc/shadow", "\n".join(shadow) + "\n", 0o640)
    write(ROOT / "etc/group", "\n".join(group) + "\n")

    # /opt: la carpeta NoBorrar ya fue borrada; queda el resto
    write(ROOT / "opt/datos_criticos/README.txt", "Datos criticos de produccion.\n", 0o644)

    # Permisos: /var/log solo root puede escribir
    os.chmod(ROOT / "var/log", 0o755)
    os.chmod(ROOT / "var/log/auth.log", 0o644)
    os.chmod(ROOT / "var/log/syslog", 0o644)

    motd = """
========================================
 srv-prod-01 - Practica forense (Linux)
========================================
Usuario: alumno
Logs: /var/log/auth.log y /var/log/syslog
Historiales: /home/*/.bash_history

Comandos utiles:
  ls -la /var/log
  grep -i noborrar /var/log/auth.log
  grep -iE "shutdown|reboot" /var/log/syslog
  cat /home/carlos.ruiz/.bash_history
  sha256sum /var/log/auth.log

En el movil, usa los botones de la web.
"""
    write(ROOT / "etc/motd", motd, 0o644)

    init = """#!/bin/sh
mount -t proc proc /proc
mount -t sysfs sysfs /sys
mount -t devtmpfs devtmpfs /dev 2>/dev/null
mkdir -p /dev/pts /tmp /run /var/run
mount -t devpts devpts /dev/pts 2>/dev/null
hostname srv-prod-01 2>/dev/null
ip link set lo up 2>/dev/null
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
export TERM=linux HOME=/home/alumno
cat /etc/motd > /dev/console
while true; do
    su - alumno < /dev/console > /dev/console 2>&1
    echo "" > /dev/console
    echo "Sesion cerrada. Volviendo a abrir consola..." > /dev/console
done
"""
    write(ROOT / "init", init, 0o755)

    # Huellas SHA-256 reales de los logs generados
    auth_hash = hashlib.sha256((ROOT / "var/log/auth.log").read_bytes()).hexdigest()
    syslog_hash = hashlib.sha256((ROOT / "var/log/syslog").read_bytes()).hexdigest()

    # Ground truth que usa la web para corregir (se compara con lo que
    # el alumno extrae de los archivos reales de la VM)
    case = {
        "id": "srv-prod-01-2026-12-15",
        "fecha": "2026-12-15",
        "hashes": {
            "auth.log": auth_hash,
            "syslog": syslog_hash,
        },
        "retos": {
            "borrado": {
                "usuario": "carlos.ruiz",
                "hora": "10:14:37",
                "ip": "192.168.56.101",
                "comando": "rm -rf /opt/datos_criticos/NoBorrar",
            },
            "apagados": {
                "corte1_usuario": "david.lopez",
                "ordenado_usuario": "ana.gomez",
                "corte2_usuario": "elena.martinez",
                "ordenado_hora": "12:38:22",
            },
            "custodia": {
                "hash": auth_hash,
            },
        },
    }
    (SITE / "data").mkdir(parents=True, exist_ok=True)
    import json
    (SITE / "data/case.json").write_text(json.dumps(case, indent=2, ensure_ascii=False) + "\n")
    print("Hashes:", case["hashes"])


def make_initrd():
    out = SITE / "assets/initrd.img"
    out.parent.mkdir(parents=True, exist_ok=True)
    cmd = f"cd {ROOT} && find . -print0 | cpio --null -o -H newc --quiet -R 0:0 | gzip -9 > {out}"
    subprocess.run(["bash", "-c", cmd], check=True)
    print("initrd:", out, out.stat().st_size)


if __name__ == "__main__":
    ensure_rootfs()
    build_logs()
    make_initrd()
