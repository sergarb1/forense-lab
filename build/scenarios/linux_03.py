"""Práctica linux-03: procesos, usuarios y sesiones.

Un sistema con dos servicios dejados corriendo (uno como root y otro como
un usuario invitado), un usuario sin shell, un operador metido en un grupo y
un historial que delata qué fichero se editó. Todo se comprueba con comandos
reales (`ps`, `netstat`, `grep`, `cat`) dentro de la VM.
"""
from scenarios import add_users, write, write_init, write_profile

ID = "linux-03"
HOST = "lab-linux-03"

PUERTO_ADMIN = 9999      # lo levanta root
PUERTO_OCULTO = 4444     # lo levanta el usuario invitado
INVITADO = "invitado"
OPERADOR = "operador"
NOLOGIN = "servicios"
GRUPO_OPERADOR = "staff"
CONF = "/etc/invitado.conf"

MOTD = """
========================================
 lab-linux-03 - Procesos y usuarios
========================================
Sistema con dos servicios corriendo:
  - uno los levanta root (puerto 9999)
  - otro lo dejo el usuario invitado (puerto 4444)

Comandos utiles:
  ps
  netstat -tln
  cat /etc/passwd
  grep operador /etc/group
  cat /home/invitado/.bash_history
  cat /etc/invitado.conf

En el movil, usa los botones de la web.
"""


def _field(path, name):
    """Valor de `nombre=valor` en un fichero de configuración."""
    for line in path.read_text().splitlines():
        if line.startswith(name + "="):
            return line.split("=", 1)[1].strip()
    raise SystemExit(f"{ID}: no encuentro {name} en {path}")


def _user_shell(rootfs, user):
    for line in (rootfs / "etc/passwd").read_text().splitlines():
        p = line.split(":")
        if p and p[0] == user:
            return p[6]
    raise SystemExit(f"{ID}: no existe el usuario {user}")


def _group_of(rootfs, user):
    """Primer grupo (no primario) al que pertenece `user`."""
    for line in (rootfs / "etc/group").read_text().splitlines():
        p = line.split(":")
        if len(p) > 3 and user in p[3].split(","):
            return p[0]
    raise SystemExit(f"{ID}: {user} no está en ningún grupo")


def build(rootfs):
    # --- El operador pertenece a un grupo de mantenimiento ---------------
    # (antes que add_users, para que su línea vaya por delante del `sudo`
    #  que ese helper añade con todos los usuarios)
    group = (rootfs / "etc/group").read_text().rstrip("\n").split("\n")
    if not any(l.startswith(GRUPO_OPERADOR + ":") for l in group):
        group.append(f"{GRUPO_OPERADOR}:x:50:{OPERADOR}")
    write(rootfs, "etc/group", "\n".join(group) + "\n")

    add_users(rootfs, [
        ("alumno", 1000, "Alumno"),
        (INVITADO, 1001, "Invitado temporal"),
        (OPERADOR, 1002, "Operador de guardia"),
    ])
    write_profile(rootfs, "alumno", HOST)

    # --- Usuario sin shell: no puede iniciar sesión ----------------------
    passwd = (rootfs / "etc/passwd").read_text().rstrip("\n").split("\n")
    shadow = (rootfs / "etc/shadow").read_text().rstrip("\n").split("\n")
    if not any(l.startswith(NOLOGIN + ":") for l in passwd):
        passwd.append(f"{NOLOGIN}:x:900:900:Cuentas del sistema:/var/empty:/sbin/nologin")
        shadow.append(f"{NOLOGIN}:!::0:::::")
    write(rootfs, "etc/passwd", "\n".join(passwd) + "\n")
    write(rootfs, "etc/shadow", "\n".join(shadow) + "\n", 0o640)

    # --- El operador pertenece a un grupo de mantenimiento ---------------
    # --- Casa del invitado: historial que delata lo que hizo -------------
    home = rootfs / f"home/{INVITADO}"
    home.mkdir(parents=True, exist_ok=True)
    home.chmod(0o755)
    write(rootfs, f"home/{INVITADO}/.profile",
          "export PATH=/usr/local/bin:/usr/bin:/bin\n"
          f"export PS1='{INVITADO}@{HOST}:\\w\\$ '\n")
    write(rootfs, f"home/{INVITADO}/.bash_history",
          "ls -la /home/invitado\n"
          f"vi {CONF}\n"
          f"chmod 666 {CONF}\n"
          f"nc -l -p {PUERTO_OCULTO} &\n", 0o644)

    # --- El fichero que editó -------------------------------------------
    write(rootfs, CONF.lstrip("/"),
          "# Configuracion del servicio improvisado\n"
          f"puerto={PUERTO_OCULTO}\n"
          "modo=abierto\n"
          "aviso=NO BORRAR\n", 0o666)

    # --- Dos servicios corriendo: root y el invitado ---------------------
    write_init(rootfs, HOST, MOTD, pre=(
        f"nc -l -p {PUERTO_ADMIN} &\n"
        f"su - {INVITADO} -c \"nc -l -p {PUERTO_OCULTO} &\"\n"
    ))

    # ---- Ground truth calculado de lo construido arriba -----------------
    if _user_shell(rootfs, NOLOGIN) != "/sbin/nologin":
        raise SystemExit(f"{ID}: {NOLOGIN} no tiene /sbin/nologin")
    if _group_of(rootfs, OPERADOR) != GRUPO_OPERADOR:
        raise SystemExit(f"{ID}: {OPERADOR} no está en {GRUPO_OPERADOR}")
    # `grep -c nologin /etc/passwd` → cuenta de cuentas sin sesión
    nologin = sum(
        1 for l in (rootfs / "etc/passwd").read_text().splitlines()
        if len(l.split(":")) > 6 and l.split(":")[6] == "/sbin/nologin"
    )

    return {
        "id": ID,
        "hashes": {},
        "answers": {
            "servicio": {
                "proceso": f"nc -l -p {PUERTO_OCULTO}",
                "usuario": INVITADO,
                "puerto_admin": PUERTO_ADMIN,
            },
            "passwd": {"nologin": NOLOGIN, "nologin_count": nologin},
            "grupos": {"operador": GRUPO_OPERADOR},
            "historial": {"fichero": CONF},
            "config": {"modo": _field(rootfs / CONF.lstrip("/"), "modo")},
        },
    }
