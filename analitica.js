/* SOLUCAR MÁS · Analítica respetuosa de la privacidad (V3.0 fase 6) — DESACTIVADA por defecto.
   - No usa cookies ni identifica personas. Solo cuenta visitas y eventos del sitio (p. ej. «cotización iniciada»).
   - Recibe los eventos «sm:track» que ya emite solucar-v2.js, que descarta patentes, correos, teléfonos,
     direcciones, nombres y RUT. Aquí se vuelve a filtrar por seguridad.
   - Proveedor previsto: Umami (código abierto; nube con plan gratuito o instalación propia). Documentación:
     https://docs.umami.is/docs/tracker-functions
   Para activarla: edita analitica-config.js (activa: true, src y websiteId de tu cuenta). Sin eso no carga nada. */
(function () {
  'use strict';
  const cfg = window.SOLUCAR_ANALITICA || {};
  if (!cfg.activa || !/^https:\/\/[a-z0-9.-]+\/[\w./-]*\.js$/i.test(cfg.src || '') || !/^[0-9a-f-]{36}$/i.test(cfg.websiteId || '')) return;
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl) return; // se respeta la preferencia del navegador
  const PII = /(patente|plate|correo|email|mail|telefono|phone|direccion|address|calle|nombre|name|rut|texto|^text$|^q$|query)/i;
  const s = document.createElement('script');
  s.defer = true; s.src = cfg.src; s.dataset.websiteId = cfg.websiteId;
  s.dataset.doNotTrack = 'true';
  // Las URL de la tienda pueden llevar la búsqueda (?q=): solo se registra la ruta, sin parámetros.
  s.dataset.excludeSearch = 'true'; s.dataset.excludeHash = 'true';
  if (cfg.dominios) s.dataset.domains = cfg.dominios;
  document.head.appendChild(s);
  const queue = [];
  const send = (name, data) => { if (window.umami && typeof window.umami.track === 'function') window.umami.track(name, data); else if (queue.length < 30) queue.push([name, data]); };
  s.addEventListener('load', () => { while (queue.length) send(...queue.shift()); });
  document.addEventListener('sm:track', e => {
    const d = e.detail || {}; const name = String(d.event || '').replace(/[^a-z0-9_]/gi, '').slice(0, 40); if (!name) return;
    const data = {};
    for (const [k, v] of Object.entries(d)) if (k !== 'event' && !PII.test(k) && (typeof v === 'number' || typeof v === 'boolean' || (typeof v === 'string' && v.length <= 40 && !/@|\d{6,}/.test(v)))) data[k] = v;
    send(name, data);
  });
})();
