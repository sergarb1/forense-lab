# ForenseLab · prácticas de Linux en el navegador

**En línea (PWA): <https://sergarb1.github.io/forense-lab/>**

Prácticas **reales** de Linux y forense en el navegador, al estilo de SQLab
pero con un Linux de verdad dentro de la página.

- Hay un **catálogo de prácticas** con selector (botón *Prácticas*): caso
  forense en `srv-prod-01`, árbol de ficheros en `lab-linux-01`, auditoría
  de permisos/red en `lab-linux-02` y procesos/usuarios en `lab-linux-03`.
- No hay tests ni preguntas tipo test: se investiga con **comandos reales**
  (`ls`, `grep`, `find`, `awk`, `sha256sum`, `tar`…) sobre archivos reales de
  una VM Alpine (kernel 6.6 i686) que corre dentro de la página con
  [v86](https://github.com/copy/v86).
- **Optimizado para móvil, sin escribir nada**: las respuestas son botones
  tocables, los comandos se lanzan con botones rápidos y, con los retos
  abiertos, el terminal y la hoja de retos se ven a la vez. La consola es la
  consola serie de la VM, no un simulador de texto.

## Cómo abrirla

### 0. En línea (GitHub Pages)

<https://sergarb1.github.io/forense-lab/>

Abre el enlace, espera al arranque y pulsa **Instalar** (o el menú del
navegador) para quedarte la PWA. Cada push a `main` vuelve a desplegarla
automáticamente con Actions (`.github/workflows/pages.yml`), que publica
la carpeta `site/`. El HTML único y `build/` **no** se publican.

### 1. Un solo archivo HTML (sin servidor)

Abre `ForenseLab.html` con doble clic (Chrome, Edge o Firefox). Lleva dentro
la web, el emulador, el kernel, el initramfs de **las cuatro prácticas** y sus
datos, así que funciona desde `file://` y sin conexión. Pesa ~31 MB; la
primera carga tarda unos segundos.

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
único. No hay servidor ni backend. Peso total: ~16 MB por práctica
(`vmlinuz-virt` 10,4 MB compartido + initramfs ~3,4 MB + v86 2,4 MB).

## Las prácticas

| Práctica | Máquina | Contenido |
|---|---|---|
| `forense-01` · ¿Quién borró los datos? | `srv-prod-01` | Borrado, caídas y cadena de custodia sobre logs reales |
| `linux-01` · Archivos, tipos y búsqueda | `lab-linux-01` | `ls`, `find`, `wc`, `du`, `tar` y enlaces sobre un árbol real |
| `linux-02` · Permisos, procesos y red | `lab-linux-02` | Bit SUID, permisos 777, puerto abierto y crontab |
| `linux-03` · Procesos, usuarios y sesiones | `lab-linux-03` | Procesos de root e invitado, shell `nologin`, grupos e historial |

Cada práctica tiene su initramfs y sus datos en dos JSON:

- `site/data/practices/<id>.json` — enunciado, retos, opciones de respuesta
  y comandos rápidos (escrito a mano).
- `site/data/cases/<id>.json` — la **verdad del terreno** (hashes y
  respuestas), *calculada* por `build/make_scenario.py` a partir de lo que
  construye el escenario: nunca se desincroniza.

El orden del selector está en `site/data/catalog.json`. Añadir una práctica
es añadir `build/scenarios/<id>.py` + su JSON + una línea en el catálogo:
no hace falta tocar JavaScript (ver `AGENTS.md`).

### Cómo se corrige

Cada campo define una regla declarativa (`eq` / `contains` / `regex` más
transformaciones como `time`, `hash`, `perms`…) y el alumno responde
**tocando la opción correcta**: sin teclado, sin escribir. El progreso y los
borradores se guardan en `localStorage`, una entrada por práctica.

### Botones rápidos (móvil)

Cada práctica trae 7 botones que envían el comando real a la VM (`ls -la
/var/log`, `grep …`, `find … | wc -l`, `sha256sum …`…). Con los retos
abiertos, el terminal queda arriba y la hoja de retos abajo: se toca el
comando, se lee la salida y se toca la respuesta sin cerrar nada.

## Reconstruir las prácticas

```bash
python3 build/make_scenario.py   # + id para solo una
# extrae build/minirootfs32.tar.gz por práctica en build/work/<id>/rootfs
# y regenera site/assets/initrd-<id>.img y site/data/cases/<id>.json
python3 build/gen_sw.py          # sw.js con la caché actualizada
python3 build/make_single.py     # ForenseLab.html al día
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

- `node build/test_data.mjs`: validación estática (~1 s) — cada reto es
  resoluble con la regla real, cada plantilla `{{…}}` resuelve, hay una sola
  opción correcta por campo y el service worker cubre todo `site/`.
- `node build/test_flow.mjs`: arranque de la VM, botones rápidos reales,
  bloqueo de escritura en `/var/log`, corrección de los 3 retos con chips
  tocables y progreso final `3 / 3`.
- `node build/test_single.mjs`: `ForenseLab.html` abierto desde `file://`
  arranca, ejecuta un comando real y corrige un reto.
- `node build/test_pwa.mjs`: manifest e iconos válidos, service worker activo
  con 31 ficheros en caché y recarga sin red con la VM en marcha.
- `node build/test_live.mjs`: el despliegue real en GitHub Pages
  (<https://sergarb1.github.io/forense-lab/>) — arranque, comando real,
  corrección por chip, service worker y recarga sin red.
