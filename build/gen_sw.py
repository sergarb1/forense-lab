#!/usr/bin/env python3
"""Genera site/sw.js a partir del árbol de site/.

Dos cosas que evitan fallos silenciosos:

  1. La lista de ficheros en caché se calcula sola. Si añades un JS, un JSON
     o un initramfs y olvidas meterlo en el service worker, la PWA deja de
     funcionar sin conexión sin avisar.
  2. El nombre de la caché lleva un hash del contenido: al cambiar cualquier
     fichero cambia el hash, se instala un SW nuevo y se purgan las cachés
     viejas. Sin esto, el alumno se quedaría con la versión anterior.

Uso: python3 build/gen_sw.py
"""
import hashlib
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "site"
OUT = SITE / "sw.js"

# sw.js se actualiza a sí mismo por HTTP; no hace falta cachearlo ni
# incluirlo en el hash (sería un bucle).
SKIP = {"sw.js"}

TEMPLATE = '''/* Service worker de ForenseLab: guarda la app y la VM en caché para uso
   sin conexión.

   GENERADO por build/gen_sw.py a partir del árbol de site/ — no lo edites a
   mano: vuelve a ejecutar ese script si cambia el contenido del sitio. */
"use strict";

const CACHE = "{cache}";

/* {count} ficheros: la web, las prácticas y la VM completa. */
const CORE = [
{items}
];

self.addEventListener("install", (event) => {{
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(CORE))
      .then(() => self.skipWaiting())
  );
}});

self.addEventListener("activate", (event) => {{
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
}});

self.addEventListener("fetch", (event) => {{
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  /* La VM pesada (kernel, initramfs, wasm: ~14 MB) va de caché. El resto
     va de red y solo cae a la caché cuando no hay red, así los cambios
     se ven enseguida y la práctica sigue funcionando sin conexión. */
  const heavy = /\\/assets\\//.test(url.pathname);

  event.respondWith(
    caches.match(req, {{ ignoreSearch: true }}).then((hit) => {{
      if (hit && heavy) return hit;
      return fetch(req).then((res) => {{
        if (res && res.ok) {{
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }}
        return res;
      }}).catch(() => hit || caches.match("index.html"));
    }})
  );
}});
'''


def site_files():
    """Todos los ficheros publicables, en orden estable."""
    found = []
    for path in sorted(SITE.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(SITE).as_posix()
        if rel in SKIP:
            continue
        found.append(rel)
    return found


def content_hash(files):
    digest = hashlib.sha256()
    for rel in files:
        digest.update(rel.encode("utf-8"))
        digest.update((SITE / rel).read_bytes())
    return digest.hexdigest()[:10]


def main():
    files = site_files()
    cache = "forenselab-" + content_hash(files)
    items = "\n".join(f'  "{f}",' for f in ["./"] + files)
    OUT.write_text(
        TEMPLATE.format(cache=cache, count=len(files) + 1, items=items),
        encoding="utf-8")
    print(f"sw.js: {len(files) + 1} ficheros en caché ({cache})")


if __name__ == "__main__":
    main()
