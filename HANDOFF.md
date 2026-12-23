# HANDOFF — traspaso de estado de ForenseLab

Fecha: 23/12/2026 · rama `main` · repo https://github.com/sergarb1/forense-lab

## Qué es

ForenseLab es una web-PWA con una **VM de Linux real (v86)** en el navegador
donde se hacen prácticas de Linux y forense. Tres prácticas publicadas:

| id | título | nivel | retos |
|---|---|---|---|
| `forense-01` | ¿Quién borró los datos? (srv-prod-01) | Intermedio | 3 |
| `linux-01` | Archivos, tipos y búsqueda (lab-linux-01) | Inicial | 5 |
| `linux-02` | Permisos, procesos y red (lab-linux-02) | Intermedio | 5 |
| `linux-03` | Procesos, usuarios y sesiones (lab-linux-03) | Intermedio | 5 |

## Hecho y verificado (todo en verde)

- **Catálogo de prácticas** con selector (`#forense-01`, `#linux-01`,
  `#linux-02`, `#linux-03` en la URL) y atajos en el manifest de la PWA.
- **Código troceado**: `site/app.js` (464 líneas) → 10 módulos en `site/js/`
  con namespace `window.FL` (scripts clásicos, sin ES modules).
- **Datos declarativos**: enunciado/retos en `site/data/practices/<id>.json`,
  verdad del terreno calculada en `site/data/cases/<id>.json` por
  `build/make_scenario.py`.
- **`build/gen_sw.py`**: genera `site/sw.js` con la lista de caché y un hash
  de contenido (invalidación automática de la caché al cambiar algo).
- **`build/make_single.py`**: `ForenseLab.html` con las 4 prácticas (30.7 MB).
- **Tests**: `test_data` (estático), `test_flow` (navegador, 3/3 retos),
  `test_single` (file://), `test_pwa` (offline), `test_live` (Pages real).
- **Móvil sin teclado**: chips tocables en todos los retos, vista dividida
  terminal-arriba/retos-abajo, objetivos ≥44 px, barra de escritura oculta
  con los retos abiertos.
- **Cambio de práctica intuitivo**: barra superior siempre visible
  (`🔍 Forense · Intermedio — ¿Quién borró los datos?  Cambiar ▾`) y
  selector con icono, badge "En curso", barra de progreso y CTA
  (Empezar/Continuar/Repasar).
- **Pistas progresivas y trucos**: `hints` de 2 niveles por reto (la 2ª
  incluye el comando exacto), pista automática tras 2 fallos y caja
  "💡 Trucos y consejos" con consejos de uso + trucos de Linux por práctica.
- Escenarios nuevos verificados **en la VM real** con `build/probe.mjs`.

## Práctica nueva linux-03 (23/12/2026)

- Escenario `build/scenarios/linux_03.py` + `site/data/practices/linux-03.json`
  + línea en el catálogo. Verificado en la VM real con `build/probe.mjs
  "#linux-03" ...` y con `test_data` (5 retos resolubles, chips válidos).
- `build/probe.mjs` acepta `#<id>` como primer argumento para elegir práctica.
- `sw.js` (34 ficheros) y `ForenseLab.html` regenerados; `test_flow`,
  `test_single` y `test_pwa` en verde.
- Pendiente: subir el `ForenseLab.html` nuevo a la Release y actualizar
  `test_live` si se añade linux-03.

## Pendiente / siguiente

1. `ForenseLab.html` (30.7 MB, 4 prácticas) regenerado; falta subirlo a la Release v1.0.0 (el asset actual tiene 3).
2. ✅ `build/test_live.mjs` actualizado a las rutas nuevas y en verde contra
   Pages (SW con 31 ficheros, corrección por chip, offline).
3. ✅ README actualizado al catálogo de prácticas y al uso sin teclado.
4. Ideas sin empezar: cuarta práctica (procesos/red más profunda), pistas
   progresivas, puntuación, traducción, modo oscuro en el panel.

## Comandos rápidos

```bash
# entorno local
cd site && python3 -m http.server 8765 --bind 127.0.0.1   # servidor de tests

# regenerar tras tocar site/
python3 build/gen_sw.py && python3 build/make_single.py

# tests (el de navegador tarda ~1 min cada uno)
node build/test_data.mjs && node build/test_flow.mjs
node build/test_single.mjs && node build/test_pwa.mjs

# verificar un escenario dentro de la VM antes de escribir sus JSON
cp site/assets/initrd-linux-02.img site/assets/initrd.img
node build/probe.mjs "find / -perm -4000 2>/dev/null"
git checkout site/assets/initrd.img   # o copiar el original de vuelta
```

## Avisos

- `site/assets/initrd-<id>.img` es un binario grande por práctica; el
  original `site/assets/initrd.img` ya no existe (borrado en este commit).
- `build/work/`, `build/rootfs/` y `ForenseLab.html` están ignorados.
- `build/scenarios/` **ya se trackea** (era código fuente, no temporal).
- El hash de `auth.log` de `forense-01` es regresión (ver AGENTS.md).
