"""Práctica forense-01: quién borró los datos en srv-prod-01.

Caso preparado del 15/12/2026. Los logs son un caso coherente y real: el
alumno los investiga con comandos reales (grep, awk, sha256sum…) en un Linux
que corre dentro del navegador. Solo lectura: root es el dueño de /var/log.
"""
from scenarios import (DEFAULT_DATE, add_users, log_line, sha256, write,
                       write_init, write_profile)

ID = "forense-01"
HOST = "srv-prod-01"
USERS = [
    ("alumno", 1000, "Alumno"),
    ("ana.gomez", 1000, "Ana Gomez"),
    ("carlos.ruiz", 1001, "Carlos Ruiz"),
    ("david.lopez", 1002, "David Lopez"),
    ("elena.martinez", 1003, "Elena Martinez"),
]

HISTORIES = {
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

MOTD = """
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


def _logs():
    """auth.log + syslog del caso. El contenido manda: de aquí salen las
    respuestas de los retos, así que cualquier cambio altera los hashes."""
    auth, sysl = [], []
    line = lambda hms, proc, msg, date=DEFAULT_DATE, **kw: log_line(
        HOST, hms, proc, msg, date, **kw)

    # ---- Ruido de días anteriores -------------------------------------
    for day in ("2026-12-13", "2026-12-14"):
        auth.append(line("08:41:12", "sshd[612]", "Accepted publickey for ana.gomez from 192.168.56.102 port 44120 ssh2", day))
        auth.append(line("08:41:12", "sshd[612]", "pam_unix(sshd:session): session opened for user ana.gomez(uid=1000) by (uid=0)", day))
        auth.append(line("08:43:05", "sudo", " ana.gomez : TTY=pts/0 ; PWD=/home/ana.gomez ; USER=root ; COMMAND=/usr/bin/apt update", day))
        auth.append(line("09:12:44", "sshd[734]", "Failed password for invalid user admin from 203.0.113.77 port 50911 ssh2", day))
        auth.append(line("09:12:46", "sshd[734]", "Disconnected from invalid user admin 203.0.113.77 port 50911 [preauth]", day))
        auth.append(line("08:41:30", "CRON[620]", "pam_unix(cron:session): session opened for user root(uid=0) by (uid=0)", day))
        auth.append(line("08:41:30", "CRON[620]", "pam_unix(cron:session): session closed for user root", day))
        sysl.append(line("08:40:02", "systemd[1]", "Startup finished in 2.184s (kernel) + 3.902s (userspace) = 6.086s.", day))
        sysl.append(line("08:45:00", "CRON[621]", "(root) CMD (run-parts /etc/cron.hourly)", day))
        sysl.append(line("09:30:00", "systemd[1]", "Started Session 4 of user ana.gomez.", day))

    # ---- Arranque inicial del día del caso ------------------------------
    sysl.append(line("08:58:40", "kernel", "Linux version 6.6.0-45-generic (buildd@lcy02-amd64-045) #45-Ubuntu SMP"))
    sysl.append(line("08:58:43", "systemd[1]", "Startup finished in 2.341s (kernel) + 4.126s (userspace) = 6.467s."))
    auth.append(line("08:58:44", "systemd-logind[498]", "New seat seat0."))

    # ================= INCIDENTE 1: borrado ==============================
    auth.append(line("10:12:05", "sshd[1873]", "Accepted password for carlos.ruiz from 192.168.56.101 port 52344 ssh2", usec=118200))
    auth.append(line("10:12:05", "sshd[1873]", "pam_unix(sshd:session): session opened for user carlos.ruiz(uid=1001) by (uid=0)", usec=305100))
    sysl.append(line("10:12:05", "systemd-logind[498]", "New session 12 of user carlos.ruiz."))
    sysl.append(line("10:12:05", "systemd[1]", "Started Session 12 of user carlos.ruiz."))
    auth.append(line("10:12:41", "sudo", " carlos.ruiz : TTY=pts/0 ; PWD=/home/carlos.ruiz ; USER=root ; COMMAND=/usr/bin/ls -la /opt/datos_criticos", usec=220400))
    auth.append(line("10:13:02", "sudo", " carlos.ruiz : TTY=pts/0 ; PWD=/opt/datos_criticos ; USER=root ; COMMAND=/usr/bin/ls -la /opt/datos_criticos/NoBorrar", usec=410900))
    auth.append(line("10:14:37", "sudo", " carlos.ruiz : TTY=pts/0 ; PWD=/opt/datos_criticos ; USER=root ; COMMAND=/usr/bin/rm -rf /opt/datos_criticos/NoBorrar", usec=482113))
    sysl.append(line("10:14:38", "systemd[1]", "session-12.scope: Deactivated successfully."))
    auth.append(line("10:15:01", "sshd[1873]", "pam_unix(sshd:session): session closed for user carlos.ruiz", usec=184500))
    auth.append(line("10:15:01", "sshd[1873]", "Disconnected from user carlos.ruiz 192.168.56.101 port 52344", usec=185900))
    sysl.append(line("10:15:01", "systemd-logind[498]", "Session 12 logged out. Waiting for processes to exit."))

    # ruido del día
    auth.append(line("10:31:10", "sshd[2011]", "Failed password for invalid user ubuntu from 198.51.100.23 port 40312 ssh2"))
    auth.append(line("10:31:13", "sshd[2011]", "Disconnected from invalid user ubuntu 198.51.100.23 port 40312 [preauth]"))
    sysl.append(line("10:45:00", "CRON[2030]", "(root) CMD (run-parts /etc/cron.hourly)"))
    auth.append(line("11:20:00", "sshd[2240]", "Accepted publickey for ana.gomez from 192.168.56.102 port 44802 ssh2"))
    auth.append(line("11:20:00", "sshd[2240]", "pam_unix(sshd:session): session opened for user ana.gomez(uid=1000) by (uid=0)"))
    auth.append(line("11:24:17", "sudo", " ana.gomez : TTY=pts/0 ; PWD=/home/ana.gomez ; USER=root ; COMMAND=/usr/bin/systemctl status nginx"))
    auth.append(line("11:25:02", "sshd[2240]", "pam_unix(sshd:session): session closed for user ana.gomez"))
    sysl.append(line("11:20:00", "systemd-logind[498]", "New session 14 of user ana.gomez."))

    # ================= CORTE ABRUPTO 1 (david.lopez) =====================
    auth.append(line("12:20:11", "sshd[2610]", "Accepted password for david.lopez from 192.168.56.103 port 51422 ssh2", usec=992400))
    auth.append(line("12:20:11", "sshd[2610]", "pam_unix(sshd:session): session opened for user david.lopez(uid=1002) by (uid=0)", usec=118800))
    sysl.append(line("12:20:11", "systemd-logind[498]", "New session 17 of user david.lopez."))
    sysl.append(line("12:20:11", "systemd[1]", "Started Session 17 of user david.lopez."))
    auth.append(line("12:23:40", "sudo", " david.lopez : TTY=pts/0 ; PWD=/home/david.lopez ; USER=root ; COMMAND=/usr/bin/systemctl restart ssh", usec=771000))
    sysl.append(line("12:23:40", "systemd[1]", "Started OpenBSD Secure Shell server."))
    sysl.append(line("12:26:44", "systemd[1]", "session-17.scope: Successfully killed process cgroup session-17.scope."))
    sysl.append(line("12:26:45", "kernel", "audit: type=1400 audit(1797314805.000:412): apparmor=\"DENIED\" operation=\"open\" profile=\"/usr/sbin/sshd\" name=\"/etc/shadow\" pid=2690 comm=\"sshd\""))
    # (sin líneas de shutdown ni de sesión cerrada: corte abrupto)
    sysl.append(line("12:31:02", "kernel", "Linux version 6.6.0-45-generic (buildd@lcy02-amd64-045) #45-Ubuntu SMP"))
    sysl.append(line("12:31:05", "systemd[1]", "Startup finished in 1.912s (kernel) + 3.870s (userspace) = 5.782s."))
    auth.append(line("12:31:05", "systemd-logind[502]", "New seat seat0."))
    auth.append(line("12:31:05", "systemd-logind[502]", "Session 17 logged out. Waiting for processes to exit."))
    sysl.append(line("12:34:01", "sshd[1612]", "Server listening on 0.0.0.0 port 22."))

    # ================= APAGADO LIMPIO (ana.gomez) ========================
    auth.append(line("12:35:10", "sshd[1705]", "Accepted publickey for ana.gomez from 192.168.56.102 port 45120 ssh2", usec=441000))
    auth.append(line("12:35:10", "sshd[1705]", "pam_unix(sshd:session): session opened for user ana.gomez(uid=1000) by (uid=0)", usec=552200))
    sysl.append(line("12:35:10", "systemd-logind[502]", "New session 1 of user ana.gomez."))
    auth.append(line("12:37:55", "sudo", " ana.gomez : TTY=pts/0 ; PWD=/home/ana.gomez ; USER=root ; COMMAND=/usr/bin/systemctl status ssh", usec=120300))
    auth.append(line("12:38:22", "sudo", " ana.gomez : TTY=pts/0 ; PWD=/home/ana.gomez ; USER=root ; COMMAND=/usr/bin/systemctl reboot", usec=338900))
    auth.append(line("12:38:22", "sshd[1705]", "pam_unix(sshd:session): session closed for user ana.gomez", usec=911000))
    sysl.append(line("12:38:22", "systemd-logind[502]", "The system will reboot now!", usec=701400))
    sysl.append(line("12:38:22", "systemd[1]", "Stopping ssh.service - OpenBSD Secure Shell server..."))
    sysl.append(line("12:38:23", "systemd[1]", "Shutting down.", usec=12000))
    sysl.append(line("12:38:23", "systemd-shutdown[1]", "Syncing filesystems and block devices.", usec=51000))
    sysl.append(line("12:38:23", "systemd-shutdown[1]", "Sending SIGTERM to remaining processes...", usec=88000))
    sysl.append(line("12:38:24", "systemd-shutdown[1]", "Rebooting.", usec=310000))

    # Tras reboot limpio
    sysl.append(line("12:40:05", "kernel", "Linux version 6.6.0-45-generic (buildd@lcy02-amd64-045) #45-Ubuntu SMP"))
    sysl.append(line("12:40:08", "systemd[1]", "Startup finished in 2.010s (kernel) + 3.744s (userspace) = 5.754s."))
    auth.append(line("12:40:08", "systemd-logind[501]", "New seat seat0."))

    # ================= CORTE ABRUPTO 2 (elena.martinez) ==================
    auth.append(line("12:42:30", "sshd[1780]", "Accepted password for elena.martinez from 192.168.56.104 port 53980 ssh2", usec=227100))
    auth.append(line("12:42:30", "sshd[1780]", "pam_unix(sshd:session): session opened for user elena.martinez(uid=1003) by (uid=0)", usec=348000))
    sysl.append(line("12:42:30", "systemd-logind[501]", "New session 2 of user elena.martinez."))
    sysl.append(line("12:42:30", "systemd[1]", "Started Session 2 of user elena.martinez."))
    auth.append(line("12:44:02", "sudo", " elena.martinez : TTY=pts/0 ; PWD=/home/elena.martinez ; USER=root ; COMMAND=/usr/bin/systemctl status docker", usec=562000))
    sysl.append(line("12:44:02", "systemd[1]", "docker.service: Scheduled restart job, restart counter is at 1."))
    sysl.append(line("12:47:19", "kernel", "docker0: port 1(veth9a1c2e) entered disabled state"))
    # (sin shutdown ni sesión cerrada: corte abrupto)
    sysl.append(line("12:50:11", "kernel", "Linux version 6.6.0-45-generic (buildd@lcy02-amd64-045) #45-Ubuntu SMP"))
    sysl.append(line("12:50:14", "systemd[1]", "Startup finished in 1.890s (kernel) + 3.930s (userspace) = 5.820s."))
    auth.append(line("12:50:14", "systemd-logind[505]", "New seat seat0."))
    auth.append(line("12:50:14", "systemd-logind[505]", "Session 2 logged out. Waiting for processes to exit."))
    sysl.append(line("12:52:00", "sshd[1620]", "Server listening on 0.0.0.0 port 22."))

    return "\n".join(auth) + "\n", "\n".join(sysl) + "\n"


def build(rootfs):
    auth, syslog = _logs()
    write(rootfs, "var/log/auth.log", auth)
    write(rootfs, "var/log/syslog", syslog)

    for user, content in HISTORIES.items():
        write(rootfs, f"home/{user}/.bash_history", content)
        write_profile(rootfs, user, HOST)

    add_users(rootfs, USERS)

    # /opt: la carpeta NoBorrar ya fue borrada; queda el resto
    write(rootfs, "opt/datos_criticos/README.txt", "Datos criticos de produccion.\n")

    # Permisos: /var/log solo root puede escribir
    (rootfs / "var/log").chmod(0o755)

    write_init(rootfs, HOST, MOTD)

    hashes = {
        "auth.log": sha256(rootfs / "var/log/auth.log"),
        "syslog": sha256(rootfs / "var/log/syslog"),
    }
    return {
        "id": ID,
        "fecha": DEFAULT_DATE,
        "hashes": hashes,
        "answers": {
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
            "custodia": {"hash": hashes["auth.log"]},
        },
    }
