/* Arranque de la VM con v86 (Linux real en el navegador).

   Dos formas de cargar los binarios:
     - embebidos (ForenseLab.html): buffers en base64, funciona desde file://
     - remotos (site/): se piden por HTTP y la PWA los guarda en caché

   El kernel y las BIOS son comunes a todas las prácticas; solo cambia el
   initramfs, que es donde vive el escenario de cada una. */
"use strict";
window.FL = window.FL || {};
(function (FL) {
  const U = FL.util;
  const EMBED = window.__FORENSE_EMBEDDED__ || null;

  let emulator = null;
  let ready = false;

  function start(opts) {
    if (typeof V86 === "undefined") {
      opts.onStatus("No se pudo cargar el emulador (libv86.js).");
      return;
    }
    try {
      let v86opts;
      if (EMBED) {
        const assets = EMBED.assets;
        const initrdB64 = assets.initrds && assets.initrds[opts.practiceId];
        if (!initrdB64) throw new Error("initrd embebido no encontrado: " + opts.practiceId);
        const wasmBytes = new Uint8Array(U.b64ToArrayBuffer(assets.wasm));
        v86opts = {
          wasm_fn: (imports) => WebAssembly
            .instantiate(wasmBytes, imports)
            .then((r) => r.instance.exports),
          bios: { buffer: U.b64ToArrayBuffer(assets.bios) },
          vga_bios: { buffer: U.b64ToArrayBuffer(assets.vga_bios) },
          bzimage: { buffer: U.b64ToArrayBuffer(assets.bzimage) },
          initrd: { buffer: U.b64ToArrayBuffer(initrdB64) },
        };
      } else {
        v86opts = {
          wasm_path: "assets/v86.wasm",
          bios: { url: "assets/seabios.bin" },
          vga_bios: { url: "assets/vgabios.bin" },
          bzimage: { url: "assets/vmlinuz-virt" },
          initrd: { url: opts.initrd || ("assets/initrd-" + opts.practiceId + ".img") },
        };
      }

      emulator = new V86(Object.assign(v86opts, {
        memory_size: 128 * 1024 * 1024,
        vga_memory_size: 2 * 1024 * 1024,
        cmdline: "console=ttyS0 quiet loglevel=3 mitigations=off noapic nolapic",
        autostart: true,
        disable_keyboard: true,
        disable_mouse: true,
        disable_speaker: true,
      }));
      emulator.add_listener("serial0-output-byte", FL.terminal.feed);
      opts.onStatus("Cargando kernel e initramfs…");
    } catch (err) {
      console.error(err && err.stack || err);
      opts.onStatus("Error al arrancar la VM: " + (err && err.message ? err.message : err));
    }
  }

  function send(cmd) {
    if (emulator) emulator.serial0_send(cmd + "\n");
  }

  FL.vm = {
    start,
    send,
    setReady: (value) => { ready = value; },
    isReady: () => ready,
    isEmbedded: () => !!EMBED,
  };

})(window.FL);
