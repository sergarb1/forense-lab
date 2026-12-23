/* Service worker de ForenseLab: guarda la app y la VM en caché para uso
   sin conexión.

   GENERADO por build/gen_sw.py a partir del árbol de site/ — no lo edites a
   mano: vuelve a ejecutar ese script si cambia el contenido del sitio. */
"use strict";

const CACHE = "forenselab-adc7f29fca";

/* 34 ficheros: la web, las prácticas y la VM completa. */
const CORE = [
  "./",
  "assets/initrd-forense-01.img",
  "assets/initrd-linux-01.img",
  "assets/initrd-linux-02.img",
  "assets/initrd-linux-03.img",
  "assets/libv86.js",
  "assets/seabios.bin",
  "assets/v86.wasm",
  "assets/vgabios.bin",
  "assets/vmlinuz-virt",
  "data/cases/forense-01.json",
  "data/cases/linux-01.json",
  "data/cases/linux-02.json",
  "data/cases/linux-03.json",
  "data/catalog.json",
  "data/practices/forense-01.json",
  "data/practices/linux-01.json",
  "data/practices/linux-02.json",
  "data/practices/linux-03.json",
  "icon-192.png",
  "icon-512.png",
  "index.html",
  "js/app.js",
  "js/catalog.js",
  "js/checks.js",
  "js/panel.js",
  "js/picker.js",
  "js/pwa.js",
  "js/state.js",
  "js/terminal.js",
  "js/util.js",
  "js/vm.js",
  "manifest.webmanifest",
  "style.css",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(CORE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  /* La VM pesada (kernel, initramfs, wasm: ~14 MB) va de caché. El resto
     va de red y solo cae a la caché cuando no hay red, así los cambios
     se ven enseguida y la práctica sigue funcionando sin conexión. */
  const heavy = /\/assets\//.test(url.pathname);

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit && heavy) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => hit || caches.match("index.html"));
    })
  );
});
