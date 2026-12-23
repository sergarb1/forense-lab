# ForenseLab · srv-prod-01

**En línea (PWA): <https://sergarb1.github.io/forense-lab/>**

Práctica forense **real** en el navegador, al estilo de SQLab pero para el
enunciado de `EnunciadoYEjemplosPracticaForense/`.

- No hay tests ni preguntas tipo test.
- El alumno escribe comandos en un **Linux real** (Alpine, kernel 6.6 i686)
  que se ejecuta dentro de la página con [v86](https://github.com/copy/v86).
- Los comandos (`ls`, `grep`, `awk`, `cat`, `sha256sum`, `tail`…) se ejecutan
  de verdad sobre archivos reales del sistema.
- Funciona desde el móvil: caja de comandos, botones rápidos y panel de retos
  deslizante. La consola es la consola serie de la VM, no un simulador de texto.

## Cómo abrirla

### 0. En línea (GitHub Pages)

<https://sergarb1.github.io/forense-lab/>

Abre el enlace, espera al arranque y pulsa **Instalar** (o el menú del
navegador) para quedarte la PWA. Cada push a `main` vuelve a desplegarla
automáticamente con Actions (`.github/workflows/pages.yml`), que publica
la carpeta `site/`. El HTML único y `build/` **no** se publican.

### 1. Un solo archivo HTML (sin servidor)

Abre `ForenseLab.html` con doble clic (Chrome, Edge o Firefox). Lleva dentro
la web, el emulador, el kernel, el initramfs y el caso, así que funciona desde
`file://` y sin conexión. Pesa ~17 MB; la primera carga tarda unos segundos.

Si no quieres compilarlo, descárgalo ya generado desde la
[Release v1.0.0](https://github.com/sergarb1/forense-lab/releases/tag/v1.0.0).

```bash
python3 build/make_single.py   # lo regenera tras cambiar site/ o el caso
```

### 2. Web / PWA instalable

```bash
cd site
python3 -m http.server 8080
# abrir http://localhost:8080 y pulsar "Instalar" (o el menú del navegador)
```

Sube el contenido de `site/` a cualquier hosting estático (GitHub Pages,
Netlify, Cloudflare Pages…) y tendrás la PWA con botón "Instalar": guarda la
app y la VM en caché (`sw.js`), por lo que después arranca sin conexión. El
service worker necesita HTTPS (o `localhost`); desde `file://` se usa el HTML
único. No hay servidor ni backend. Peso total: ~16 MB (`vmlinuz-virt` 10,4 MB
+ `initrd.img` 3,4 MB + v86 2,4 MB).

## Qué contiene el caso

Caso preparado del 15/12/2026 en `srv-prod-01`:

| Evidencia | Archivo real en la VM |
|---|---|
| Conexiones SSH y `sudo` | `/var/log/auth.log` |
| Arranques, apagados y cortes | `/var/log/syslog` |
| Ruido de historiales | `/home/*/.bash_history` |
| Huella de integridad | `sha256sum /var/log/auth.log` |

Los logs son de solo lectura para `alumno` (root es el dueño, permisos 644).

### Retos

1. **¿Quién borró NoBorrar?** Usuario, hora, IP de origen y comando.
2. **Caídas y apagado ordenado.** Qué usuario tenía sesión abierta en cada
   corte abrupto y quién hizo el reinicio limpio (usuario y hora).
3. **Cadena de custodia.** SHA-256 real de `/var/log/auth.log`.

Cada reto se corrige comparando lo que escribe el alumno con los datos del
caso (`site/data/case.json`). El progreso y los borradores se guardan en
`localStorage`.

### Botones rápidos (móvil)

`ls /var/log`, `Buscar NoBorrar`, `Apagados y arranques`, `Sesiones SSH`,
`Historial carlos`, `Hash auth.log`, `Ayuda`. Cada botón envía el comando real
a la VM.

## Reconstruir el initramfs

```bash
# Requisitos: rootfs de Alpine x86 3.20 ya extraído en build/rootfs
#   alpine-minirootfs-3.20.9-x86.tar.gz
python3 build/make_scenario.py
# regenera build/rootfs, site/assets/initrd.img y site/data/case.json
```

El kernel usado es `vmlinuz-lts` de Alpine 3.20 x86 (32 bits; v86 no emula
x86-64) y arranca con `console=ttyS0 noapic nolapic`.

## Límites (honestos)

- En esta versión el caso está **pregenerado**; el alumno no monta la VM ni
  provoca los incidentes como en el enunciado original. La investigación sí
  es real: comandos reales sobre logs reales.
- No hay SSH desde el PC del alumno, ni VirtualBox, ni `last -x`, ni
  `journalctl`, ni cortes de corriente reales. Esos aspectos quedan para la
  versión con contenedor/servidor.
- El motor es BusyBox + Alpine, no Ubuntu completo. Los comandos son los
  mismos (`grep`, `awk`, `cat`, `sha256sum`, `tail`…), pero no verás systemd
  en ejecución.

## Pruebas hechas

- `node build/test_live.mjs`: el despliegue real en GitHub Pages
  (<https://sergarb1.github.io/forense-lab/>) — arranque de la VM, comando real,
  corrección de un reto, service worker activo con 14 ficheros en caché y
  recarga sin red.
- `node build/test_flow.mjs`: arranque de la VM, botones rápidos reales,
  bloqueo de escritura en `/var/log`, corrección de los 3 retos y progreso
  final `3 / 3`.
- `node build/test_single.mjs`: `ForenseLab.html` abierto desde `file://`
  arranca, ejecuta un comando real y corrige un reto.
- `node build/test_pwa.mjs`: manifest e iconos válidos, service worker activo
  con 14 ficheros en caché y recarga sin red con la VM en marcha.
