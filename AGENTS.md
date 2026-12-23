# AGENTS.md — ForenseLab

Guía para cualquier agente de IA que trabaje en este repositorio.
Objetivo del proyecto: **prácticas reales de Linux y forense que se hacen
desde el navegador**, con una VM (v86 + kernel Linux real) instalable como
PWA y publicada en GitHub Pages.

## Arquitectura en una línea

```
build/  →  genera  →  site/  →  GitHub Pages  →  https://sergarb1.github.io/forense-lab/
```

- **`build/scenarios/<id>.py`** — código fuente de cada práctica.
  Cada módulo expone `build(rootfs) -> {"hashes", "answers"}` y construye su
  propio escenario dentro de un rootfs Alpine limpio.
- **`build/make_scenario.py`** — descubre los módulos, extrae el rootfs en
  `build/work/<id>/rootfs`, genera `site/assets/initrd-<id>.img` y
  **la verdad del terreno** `site/data/cases/<id>.json` (hashes y respuestas
  calculados de lo construido, nunca escritos a mano).
- **`site/data/practices/<id>.json`** — enunciado, retos y comandos rápidos.
  Escrito a mano, declarativo. El chequeo es `eq` / `contains` / `regex` +
  `transforms` (ver `site/js/checks.js`). Cada reto lleva `hints` (2+
  pistas progresivas: la general y luego la concreta con el comando) y la
  práctica lleva `tips` (trucos mostrados en la caja 💡) e `icon`.
- **`site/data/catalog.json`** — orden de las prácticas. Añadir una práctica
  = módulo en `build/scenarios/` + JSON de práctica + línea en el catálogo.
- **`site/js/*.js`** — módulos clásicos (IIFE) sobre `window.FL`, en este
  orden de carga: `util → checks → state → terminal → vm → panel → catalog →
  picker → pwa → app`. **No usar ES modules**: el HTML único y `file://`
  lo exigen.
- **`build/gen_sw.py`** — genera `site/sw.js` con la lista de caché y un hash
  de contenido. Ejecutar tras **cualquier** cambio en `site/`.
- **`build/make_single.py`** — genera `ForenseLab.html` (31 MB, 4 prácticas
  embebidas; fuera de git, se publica como asset de la Release).

## Reglas que no se rompen

1. **Nunca editar `site/sw.js` a mano** → `python3 build/gen_sw.py`.
2. **Nunca editar `ForenseLab.html` a mano** → `python3 build/make_single.py`.
3. La verdad del terreno se **calcula** en los escenarios; si quieres cambiar
   una respuesta, cambia la construcción y regenera.
4. Módulos JS clásicos con IIFE sobre `window.FL` (sin `import`/`export`).
5. Interfaz, textos y respuestas **en español**.
6. El caso forense original (`forense-01`) es regresión: su `auth.log` debe
   conservar el hash `84a45f94d23970d12c21addb5ef0b682659bd5e9273791e28c4753a2bf94a1b6`.

## Flujo de trabajo tras tocar `site/`

```bash
python3 build/gen_sw.py        # sw.js con la caché actualizada
python3 build/make_single.py   # ForenseLab.html al día

node build/test_data.mjs       # datos: retos resolubles, sw cubre todo (~1 s)
node build/test_flow.mjs       # flujo real en el navegador (~60 s)
node build/test_single.mjs     # ForenseLab.html desde file:// (~40 s)
node build/test_pwa.mjs        # service worker y modo offline (~60 s)
```

Los tests de navegador necesitan el servidor local:

```bash
cd site && python3 -m http.server 8765 --bind 127.0.0.1   # en segundo plano
```

`build/test_live.mjs` comprueba el despliegue real de Pages.
`build/probe.mjs "<cmd>" "<cmd>"…` ejecuta comandos en la VM y devuelve la
terminal (para verificar escenarios antes de redactar los JSON).

## Móvil (prioridad)

La app se usa con el dedo, **sin escribir**:

- Cada campo de reto lleva `options` → chips tocables (44 px) en vez de input.
  `test_data.mjs` exige que **exactamente una** opción pase la corrección.
- En pantallas ≤980 px, con los retos abiertos el terminal ocupa la parte
  superior y la hoja de retos la inferior: se lanzan comandos y se lee la
  salida sin cerrar nada. La barra de escritura libre se oculta ahí.
- Objetivos táctiles ≥44 px; el input de texto es opcional (16 px para evitar
  el zoom de iOS).

## Publicación

- Repo: https://github.com/sergarb1/forense-lab (rama `main`)
- Web: https://sergarb1.github.io/forense-lab/ (Actions → Pages, no legacy)
- Release v1.0.0: asset `ForenseLab.html` (regenerar y subirlo si cambia)
- `git push` despliega solo; el service worker se invalida por hash de
  contenido, así que los usuarios reciben la versión nueva sin recargar a mano.
