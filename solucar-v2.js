/* SOLUCAR MÁS · Módulo compartido v2 (2026-12-06)
   Patente y «mi vehículo», barra inferior móvil, WhatsApp contextual, historial de búsqueda,
   favoritos, comparador y bus de analítica sin rastreadores.
   No reemplaza app.js: lo complementa. Todo es opcional y degrada con elegancia. */
(() => {
  'use strict';
  if (window.SM) return;
  const PHONE = '56922524480';
  const KEYS = {
    vehicle: 'solucar-vehiculo-v1',
    history: 'solucar-busquedas-v1',
    favs: 'solucar-favoritos-v1',
    compare: 'solucar-comparar-v1',
    consent: 'solucar-analitica-consentimiento',
    cart: 'solucar-cart-v3'
  };
  const read = (k, fb, store = localStorage) => { try { const v = JSON.parse(store.getItem(k)); return v ?? fb; } catch { return fb; } };
  const write = (k, v, store = localStorage) => { try { store.setItem(k, JSON.stringify(v)); } catch { /* modo privado */ } };
  const clean = (v, max = 80) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.filter(k => k != null && k !== false));
    return n;
  };
  const money = n => new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(n);

  /* ---------- Patentes chilenas ---------- */
  const plate = {
    normalize(raw) {
      let p = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      if (/^[A-Z]{3}[0-9]{2}$/.test(p)) p = p.slice(0, 3) + '0' + p.slice(3); // misma regla que app.js
      return p;
    },
    // Formatos usados en Chile: AA·1234 (antiguo), BBBB·12 (nuevo), motos AAA·012 / AA·123 (antiguas).
    kind(p) {
      if (/^[A-Z]{2}[0-9]{4}$/.test(p)) return 'antigua';
      if (/^[BCDFGHJKLPRSTVWXYZ]{4}[0-9]{2}$/.test(p)) return 'nueva';
      if (/^[A-Z]{3}0[0-9]{2}$/.test(p)) return 'moto';
      if (/^[A-Z0-9]{6}$/.test(p)) return 'otra'; // se acepta como antes; se avisa sin bloquear
      return '';
    },
    pretty(p) { return /^[A-Z]{4}[0-9]{2}$/.test(p) ? p.slice(0, 4) + '·' + p.slice(4) : /^[A-Z]{2}[0-9]{4}$/.test(p) ? p.slice(0, 2) + '·' + p.slice(2) : p; }
  };

  /* ---------- Mi vehículo ---------- */
  let vehicleRevision = 0;
  // Algunos proveedores devuelven el número de serie como motor. No inferir el código por prefijo.
  function motorData(v) {
    const engine = clean(v.engine, 60);
    const serial = /^(?=[A-Z0-9-]{10,}$)(?=.*[0-9]{5})[A-Z0-9-]+$/i.test(engine);
    return { engine: serial ? '' : engine, enginePending: serial || (!engine && v.enginePending === true) };
  }
  const vehicle = {
    get() {
      const v = read(KEYS.vehicle, null);
      if (!v || typeof v !== 'object') return null;
      const out = { plate: plate.normalize(v.plate), brand: clean(v.brand, 60), model: clean(v.model, 60), year: /^\d{4}$/.test(String(v.year)) ? Number(v.year) : null, ...motorData(v), version: clean(v.version, 60), fuel: clean(v.fuel, 60) };
      return out.brand || out.model || out.plate ? out : null;
    },
    set(v) { ++vehicleRevision; write(KEYS.vehicle, { plate: plate.normalize(v.plate), brand: clean(v.brand, 60), model: clean(v.model, 60), year: v.year ? Number(v.year) : null, ...motorData(v), version: clean(v.version, 60), fuel: clean(v.fuel, 60), savedAt: Date.now() }); emit('sm:vehicle', vehicle.get()); },
    clear() { ++vehicleRevision; try { localStorage.removeItem(KEYS.vehicle); } catch {} emit('sm:vehicle', null); },
    label(v = vehicle.get(), withPlate = false) {
      if (!v) return '';
      const main = [v.brand, v.model, v.year].filter(Boolean).join(' ');
      const extra = [v.engine, v.version].filter(Boolean).map(x => ' · ' + x).join('');
      const pl = withPlate && v.plate ? ` (patente ${plate.pretty(v.plate)})` : '';
      return (main + extra || (v.plate ? 'Patente ' + plate.pretty(v.plate) : '')) + (main ? pl : '');
    }
  };
  const emit = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));

  /* ---------- Identificar el vehículo con la patente ----------
     Usa la función opcional «vehiculo-patente» (AutoRiesgo). Si no está publicada o no encuentra datos,
     se guarda solo la patente: con ella igual se puede cotizar. Nunca trae datos del propietario. */
  const plateCache = new Map();
  async function lookupPlate(p) {
    if (plateCache.has(p)) return plateCache.get(p);
    const cfg = window.SOLUCAR_AUTH_CONFIG || {};
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(cfg.url || '') || !cfg.publishableKey) return { down: true };
    try {
      const r = await fetch(cfg.url.replace(/\/$/, '') + '/functions/v1/vehiculo-patente', {
        method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.publishableKey },
        body: JSON.stringify({ patente: p }), signal: AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined
      });
      const d = await r.json().catch(() => ({}));
      const res = r.ok && d.ok && d.vehiculo ? { vehiculo: d.vehiculo } : r.status === 404 && !d.error ? { down: true } : r.status === 404 ? { notFound: true } : { temporary: true };
      if (res.vehiculo || res.notFound) plateCache.set(p, res);
      return res;
    } catch { return { temporary: true }; }
  }
  /* Consulta y guarda «mi vehículo». valid() permite descartar la respuesta si el cliente cambió la patente. */
  async function identify(p, { source = 'web', valid = () => true } = {}) {
    track('plate_search', { source });
    const revision = ++vehicleRevision, prev = vehicle.get(), res = await lookupPlate(p);
    if (revision !== vehicleRevision || !valid()) return null;
    track('plate_lookup', { found: !!res.vehiculo, source });
    if (res.vehiculo) {
      const d = res.vehiculo;
      vehicle.set({ plate: p, brand: d.marca || '', model: d.modelo || '', year: /^\d{4}$/.test(String(d.anio || '')) ? d.anio : null, engine: d.motor || '', version: d.version || '', fuel: d.combustible || '' });
      return { found: true, plate: p, vehicle: vehicle.get(), message: 'Datos de referencia: no confirman por sí solos la compatibilidad de una pieza.' };
    }
    // Sin datos automáticos: se conserva lo que el cliente ya había indicado para esta misma patente.
    vehicle.set({ ...(prev && prev.plate === p ? prev : {}), plate: p });
    return { found: false, plate: p, vehicle: vehicle.get(), message: (res.notFound ? 'No encontramos datos técnicos para esta patente.' : 'No pudimos identificar el vehículo en este momento.') + ' Con la patente igual podemos cotizar.' };
  }

  /* ---------- Analítica sin rastreadores (preparada) ----------
     Solo emite eventos internos. Si en el futuro se configura una herramienta,
     window.dataLayer recibe eventos únicamente con consentimiento explícito.
     Nunca se envían patentes, correos, teléfonos, direcciones ni nombres. */
  const PII = /(patente|plate|correo|email|mail|telefono|phone|direccion|address|calle|nombre|name|rut)/i;
  function track(event, props = {}) {
    const safe = {};
    for (const [k, v] of Object.entries(props || {})) {
      if (PII.test(k) && k !== 'product_name') continue;
      if (typeof v === 'string') safe[k] = v.slice(0, 80); else if (typeof v === 'number' || typeof v === 'boolean') safe[k] = v;
    }
    emit('sm:track', { event, ...safe });
    if (read(KEYS.consent, null) === 'granted' && Array.isArray(window.dataLayer)) window.dataLayer.push({ event: 'sm_' + event, ...safe });
  }

  /* ---------- WhatsApp contextual ---------- */
  let waContext = '';
  const wa = {
    url(text) { return 'https://wa.me/' + PHONE + (text ? '?text=' + encodeURIComponent(text.slice(0, 900)) : ''); },
    setContext(text) { waContext = clean(text, 600); },
    message(extra) {
      const v = vehicle.get();
      const parts = ['Hola Solucar Más.'];
      if (extra || waContext) parts.push(extra || waContext);
      if (v && (v.brand || v.model)) parts.push('Mi vehículo: ' + vehicle.label(v) + '.');
      return parts.join(' ');
    },
    open(extra, source = 'general') { track('whatsapp_click', { source }); window.open(wa.url(wa.message(extra)), '_blank', 'noopener,noreferrer'); }
  };
  // Cualquier enlace a wa.me sin texto recibe el contexto de la página al hacer clic.
  document.addEventListener('click', e => {
    const a = e.target.closest?.('a[href^="https://wa.me/"]');
    if (!a) return;
    track('whatsapp_click', { source: a.dataset.waSource || document.body.dataset.page || 'web' });
    if (a.href.includes('?text=') || a.dataset.waPlain === '1') return;
    a.href = wa.url(wa.message());
  }, true);

  /* ---------- Búsqueda: normalización, sinónimos e historial ---------- */
  const deaccent = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const SYN = [
    // [término canónico que se envía al buscador, variantes y errores comunes]
    ['pastilla', ['pastillas de freno', 'pastilla freno', 'pastillas freno', 'pastillas delanteras', 'pastillas traseras', 'balata', 'balatas', 'pastiya', 'pastiyas', 'patillas', 'pastilla de freno']],
    ['disco', ['disco de freno', 'discos de freno', 'disco freno']],
    ['freno', ['frenos', 'frenado', 'freos']],
    ['filtro de aceite', ['filtro aceite', 'filtro de aseite', 'filtro aseite']],
    ['filtro de aire', ['filtro aire', 'filtro de aire motor']],
    ['filtro de combustible', ['filtro combustible', 'filtro petroleo', 'filtro de petroleo', 'filtro bencina', 'filtro diesel']],
    ['filtro', ['filtros', 'filtr', 'fitro', 'fltro']],
    ['aceite', ['aseite', 'aceites', 'lubricante', 'lubricantes', 'aceite motor', 'aceite de motor']],
    ['refrigerante', ['anticongelante', 'coolant', 'refrijerante', 'liquido refrigerante', 'agua radiador']],
    ['ampolleta', ['ampolletas', 'ampoyeta', 'ampolleta foco', 'foco', 'focos', 'bombillo', 'bombilla', 'luz', 'luces']],
    ['limpiaparabrisas', ['plumilla', 'plumillas', 'escobilla', 'escobillas', 'limpia parabrisas', 'limpiaparabrisa', 'wiper']],
    ['bateria', ['baterias', 'acumulador', 'bateria auto']],
    ['amortiguador', ['amortiguadores', 'amortiguacion']],
    ['correa', ['correas', 'correa distribucion', 'correa de distribucion', 'correa alternador']],
    ['bujia', ['bujias', 'bujía', 'bujías']],
    ['embrague', ['clutch', 'kit de embrague', 'embrage']],
    ['radiador', ['radiadores']],
    ['optico', ['optica', 'opticos', 'foco delantero', 'farol', 'faro']]
  ];
  const VOCAB_GROUP = new Map();
  SYN.forEach(([c, v], i) => [c, ...v].forEach(t => deaccent(t).toLowerCase().split(' ').filter(w => w.length >= 4).forEach(w => { if (!VOCAB_GROUP.has(w)) VOCAB_GROUP.set(w, i); })));
  const VOCAB = [...VOCAB_GROUP.keys()];
  function editDistance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let best = i;
      for (let j = 1; j <= b.length; j++) {
        let d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 1); // transposición
        cur[j] = d; if (d < best) best = d;
      }
      if (best > max) return max + 1;
      prev2 = prev; prev = cur;
    }
    return prev[b.length];
  }
  function closestWord(w) {
    if (VOCAB.includes(w)) return null;
    const max = w.length >= 7 ? 2 : 1;
    let hit = null, bestD = max + 1, tie = false;
    for (const v of VOCAB) {
      const d = editDistance(w, v, max);
      if (d < bestD) { bestD = d; hit = v; tie = false; }
      else if (d === bestD && VOCAB_GROUP.get(v) !== VOCAB_GROUP.get(hit)) tie = true; // empate entre piezas distintas
    }
    return hit && !tie ? hit : null; // si hay empate no adivinamos
  }
  function searchCandidates(raw) {
    const q = clean(raw, 100);
    if (!q) return [];
    const base = deaccent(q).toLowerCase().replace(/\s+/g, ' ');
    const out = [q];
    const push = s => { if (s && !out.some(x => deaccent(x).toLowerCase() === deaccent(s).toLowerCase())) out.push(s); };
    push(base);
    for (const [canon, vars] of SYN) {
      if (base === canon || vars.some(v => base === deaccent(v) || base.includes(deaccent(v)))) push(canon);
    }
    // V3.0: tolerancia a errores de tipeo (distancia de edición contra el vocabulario conocido).
    // Solo corrige palabras de 4+ letras y nunca códigos con números (OEM, SKU).
    const fixed = base.split(' ').map(w => (w.length < 4 || /\d/.test(w)) ? w : (closestWord(w) || w)).join(' ');
    if (fixed !== base) {
      push(fixed);
      for (const [canon, vars] of SYN) if (fixed === canon || vars.some(v => fixed === deaccent(v))) push(canon);
    }
    // Singular simple: "pastillas" -> "pastilla", "frenos" -> "freno"
    push(base.split(' ').map(w => w.length > 4 && w.endsWith('es') && !w.endsWith('ces') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w).join(' '));
    // Palabra más significativa (descarta conectores)
    const words = base.split(' ').filter(w => w.length > 2 && !['de', 'del', 'para', 'con', 'los', 'las', 'una', 'uno'].includes(w));
    if (words.length > 1) push(words.sort((a, b) => b.length - a.length)[0]);
    return out.slice(0, 6);
  }
  const isTerm = s => SYN.some(([canon]) => canon === s); // nombre de pieza conocido (no una variante mal escrita)
  const history = {
    list() { const h = read(KEYS.history, []); return Array.isArray(h) ? h.filter(x => typeof x === 'string').slice(0, 8) : []; },
    add(q) {
      q = clean(q, 60); if (q.length < 2 || /^[A-Z]{2,4}\d{2,4}$/i.test(q.replace(/\W/g, ''))) return; // no guarda patentes
      write(KEYS.history, [q, ...history.list().filter(x => x.toLowerCase() !== q.toLowerCase())].slice(0, 8));
    },
    clear() { write(KEYS.history, []); }
  };

  /* ---------- Favoritos ---------- */
  const favs = {
    list() { const f = read(KEYS.favs, []); return Array.isArray(f) ? f.filter(x => x && /^[a-z0-9-]{3,50}$/.test(x.id)).slice(0, 60) : []; },
    has(id) { return favs.list().some(x => x.id === id); },
    toggle(p) {
      const list = favs.list();
      const on = !list.some(x => x.id === p.id);
      write(KEYS.favs, on ? [{ id: p.id, name: clean(p.name, 130), at: Date.now() }, ...list].slice(0, 60) : list.filter(x => x.id !== p.id));
      emit('sm:favs', favs.list()); track(on ? 'favorite_add' : 'favorite_remove', { product_id: p.id });
      return on;
    }
  };

  /* ---------- Comparador (hasta 3, misma categoría) ---------- */
  const compare = {
    list() { const c = read(KEYS.compare, [], sessionStorage); return Array.isArray(c) ? c.slice(0, 3) : []; },
    has(id) { return compare.list().some(x => x.id === id); },
    toggle(p) {
      let list = compare.list();
      if (list.some(x => x.id === p.id)) list = list.filter(x => x.id !== p.id);
      else {
        if (list.length >= 3) return { ok: false, msg: 'Puedes comparar hasta 3 productos.' };
        if (list.length && list[0].category !== p.category) return { ok: false, msg: 'Compara productos de una misma categoría (' + list[0].category + ').' };
        list.push(p);
      }
      write(KEYS.compare, list, sessionStorage); emit('sm:compare', list); return { ok: true };
    },
    clear() { write(KEYS.compare, [], sessionStorage); emit('sm:compare', []); }
  };

  /* ---------- Patente: placa y formulario reutilizables ---------- */
  const plateTag = v => v?.plate ? el('span', { class: 'placa placa-chica' }, el('b', { text: plate.pretty(v.plate) })) : null;
  function plateField(input) { return el('span', { class: 'placa' }, input, el('span', { 'aria-hidden': 'true', text: 'CHILE' })); }
  function onlyPlate(input) { input.addEventListener('input', () => { input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); input.removeAttribute('aria-invalid'); }); }
  function plateForm({ id, button = 'Identificar', label = 'Patente de tu vehículo', value = '', source = 'web', quiet = false, onDone } = {}) {
    const input = el('input', { id, maxlength: 8, autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false', placeholder: 'BBBB12', value });
    const go = el('button', { type: 'submit', class: 'button ' + (quiet ? 'button-outline' : 'button-primary'), text: button }), status = el('p', { class: 'patente-estado', role: 'status' });
    const form = el('form', { class: 'patente-mini', novalidate: true }, el('label', { for: id, text: label }), el('div', { class: 'patente-fila' }, plateField(input), go), status);
    onlyPlate(input);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const p = plate.normalize(input.value);
      if (!/^[A-Z0-9]{6}$/.test(p)) { input.setAttribute('aria-invalid', 'true'); status.textContent = 'Escribe una patente chilena, como BBBB12 o AB1234.'; input.focus(); return; }
      input.value = p; go.disabled = true; status.textContent = 'Identificando tu vehículo…';
      const r = await identify(p, { source, valid: () => input.isConnected && input.closest('dialog')?.open !== false && plate.normalize(input.value) === p });
      go.disabled = false; if (!r) { status.textContent = ''; return; }
      status.textContent = r.found ? '' : r.message; onDone?.(r);
    });
    return form;
  }

  /* ---------- Diálogo «Mi vehículo» ----------
     La patente basta. Marca, modelo y año quedan como corrección opcional. */
  let vDialog;
  function openVehicle({ note = '', manual = false } = {}) {
    if (!vDialog) {
      vDialog = el('dialog', { class: 'sm2-dialog dialogo-vehiculo', 'aria-labelledby': 'smVehTitle' });
      vDialog.addEventListener('click', e => { if (e.target === vDialog) vDialog.close(); });
      document.body.append(vDialog);
    }
    paintVehicleDialog({ note, manual });
    if (!vDialog.open) vDialog.showModal();
    vDialog.querySelector(manual ? '#smVehBrand' : vehicle.get()?.brand ? '.button-primary' : '#smVehPlate')?.focus();
  }
  function paintVehicleDialog({ note = '', manual = false } = {}) {
    const v = vehicle.get(), known = !!(v && (v.brand || v.model));
    const head = el('div', { class: 'sm2-dialog-head' }, el('h2', { id: 'smVehTitle', text: 'Mi vehículo' }), el('button', { type: 'button', class: 'sm2-x', 'aria-label': 'Cerrar', onclick: () => vDialog.close() }, svg('close')));
    const f = (id, label, attrs) => el('label', { class: 'sm2-field', for: id }, el('span', { text: label }), el('input', { id, autocomplete: 'off', ...attrs }));
    const status = el('p', { class: 'form-status', role: 'status' });
    const accountBox = el('label', { class: 'sm2-check', hidden: true }, el('input', { type: 'checkbox', id: 'smVehAccount' }), el('span', { text: 'Guardar también en mi cuenta' }));
    const form = el('form', { class: 'sm2-veh-form', novalidate: true },
      el('div', { class: 'sm2-grid2' },
        f('smVehBrand', 'Marca', { maxlength: 60, placeholder: 'Ej.: Toyota', value: v?.brand || '' }),
        f('smVehModel', 'Modelo', { maxlength: 60, placeholder: 'Ej.: Yaris', value: v?.model || '' }),
        f('smVehYear', 'Año', { type: 'number', min: 1950, max: new Date().getFullYear() + 1, inputmode: 'numeric', placeholder: 'Ej.: 2019', value: v?.year || '' }),
        f('smVehEngine', 'Motor o cilindrada (opcional)', { maxlength: 60, placeholder: 'Ej. 1.5 bencina', value: v?.engine || '' }),
        f('smVehVersion', 'Versión (opcional)', { maxlength: 60, placeholder: 'Ej. GLX', value: v?.version || '' }),
        f('smVehFuel', 'Combustible (opcional)', { maxlength: 60, placeholder: 'Ej. Bencina', value: v?.fuel || '' })),
      v?.enginePending ? el('p', { class: 'sm2-help', text: 'El dato recibido parece un número de serie. Ingresa el código de motor o la cilindrada que indica el fabricante.' }) : null,
      known && v?.plate ? el('p', { class: 'sm2-help', text: 'Si cambias la marca o el modelo, se desvinculará la patente. Revisa también el año, motor y versión.' }) : null,
      accountBox, status, el('button', { type: 'submit', class: 'button button-outline', text: 'Guardar estos datos' }));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const val = id => form.querySelector(id).value.trim(), y = form.querySelector('#smVehYear');
      if (!val('#smVehBrand')) { status.textContent = 'Escribe la marca.'; form.querySelector('#smVehBrand').focus(); return; }
      if (y.value && !y.checkValidity()) { status.textContent = 'Revisa el año.'; y.focus(); return; }
      if (motorData({engine:val('#smVehEngine')}).enginePending) { status.textContent = 'Revisa el motor. Usa su código o cilindrada, sin el número de serie.'; form.querySelector('#smVehEngine').focus(); return; }
      const changed = (prior, key) => prior && prior.toLowerCase() !== val(key).toLowerCase();
      const other = changed(v?.brand, '#smVehBrand') || changed(v?.model, '#smVehModel');
      vehicle.set({ plate: other ? '' : v?.plate || '', brand: val('#smVehBrand'), model: val('#smVehModel'), year: y.value,
        engine: val('#smVehEngine'), enginePending: !other && v?.enginePending, version: val('#smVehVersion'), fuel: val('#smVehFuel') });
      track('vehicle_saved', { has_year: !!y.value });
      if (form.querySelector('#smVehAccount').checked) await saveToAccount(vehicle.get(), status);
      if (document.querySelector('#productDetail[open],.mr-detail[open]')) vDialog.close();
      else { paintVehicleDialog(); vDialog.querySelector('.button-primary')?.focus(); }
      toast('Vehículo guardado: ' + vehicle.label());
    });
    const edit = el('details', { class: 'vehiculo-corregir', open: manual || (!!note && !known) }, el('summary', { text: known ? 'Corregir los datos' : v?.plate ? 'Indicar marca y modelo (opcional)' : 'No tengo la patente a mano' }), form);
    const quote = el('a', { class: 'button ' + (known ? 'button-outline' : 'button-primary'), href: 'index.html#cotizar', text: 'Cotizar con mi patente', onclick: () => vDialog.close() });
    const drop = el('button', { type: 'button', class: 'enlace', text: 'Quitar vehículo', onclick: () => { vehicle.clear(); vDialog.close(); toast('Quitamos el vehículo de este navegador.'); } });
    const again = plateForm({ id: 'smVehPlate', source: 'vehiculo', button: 'Identificar', quiet: !!v, label: known ? 'Usar otra patente' : 'Escribe tu patente', value: known ? '' : v?.plate || '',
      onDone: r => { if (r.found && document.querySelector('#productDetail[open],.mr-detail[open]')) { vDialog.close(); return; } paintVehicleDialog({ note: r.found ? '' : r.message }); vDialog.querySelector(r.found ? '.button-primary' : '#smVehPlate')?.focus(); } });
    vDialog.replaceChildren(...[head,
      v ? el('div', { class: 'vehiculo-actual' }, plateTag(v), known ? el('strong', { text: vehicle.label(v) }) : null, note ? el('p', { text: note }) : null) : null,
      known ? el('div', { class: 'sm2-actions' }, el('a', { class: 'button button-primary', href: 'tienda.html?vehiculo=1', text: 'Ver repuestos para mi vehículo' }), quote) : null,
      again, known ? null : el('p', { class: 'sm2-help', text: 'Con la patente identificamos marca, modelo y año. Nunca mostramos datos del propietario.' }),
      !known && v?.plate ? el('div', { class: 'sm2-actions' }, quote) : null,
      edit, el('p', { class: 'sm2-help vehiculo-pie' }, 'Se guarda solo en este navegador. ', v ? drop : null)].filter(Boolean));
    accountSession().then(ses => { if (ses) accountBox.hidden = false; });
  }
  let client = null;
  function supa() {
    const cfg = window.SOLUCAR_AUTH_CONFIG || {};
    if (client) return client;
    if (!window.supabase?.createClient || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(cfg.url || '') || !cfg.publishableKey) return null;
    client = window.supabase.createClient(cfg.url, cfg.publishableKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
    return client;
  }
  async function accountSession() { try { const c = supa(); if (!c) return null; const { data } = await c.auth.getSession(); return data.session?.user?.email_confirmed_at ? data.session : null; } catch { return null; } }
  async function saveToAccount(v, status) {
    // Usa la tabla existente customer_vehicles (RLS: cada usuario solo ve y crea sus propios vehículos).
    try {
      const s = await accountSession(); if (!s || !v?.brand) throw Error('Inicia sesión para guardarlo en tu cuenta.');
      const c = supa();
      const { data: rows } = await c.from('customer_vehicles').select('id,brand,model,plate').eq('user_id', s.user.id);
      if ((rows || []).some(r => (r.plate && r.plate === v.plate) || (r.brand === v.brand && r.model === (v.model || '')))) { toast('Este vehículo ya estaba en tu cuenta.'); return; }
      const { error } = await c.from('customer_vehicles').insert({ user_id: s.user.id, brand: v.brand, model: v.model || '-', year: v.year, plate: v.plate || null, nickname: null });
      if (error) throw error;
      toast('Vehículo guardado también en tu cuenta.');
    } catch (e) { if (status) status.textContent = e.message || 'No se pudo guardar en tu cuenta; quedó guardado en este navegador.'; }
  }

  /* ---------- «Mi vehículo» siempre a la vista: botón del buscador y panel de la tienda ---------- */
  function renderVehicleBars() {
    const v = vehicle.get(), known = !!(v && (v.brand || v.model));
    for (const b of document.querySelectorAll('[data-vehiculo-boton]')) {
      const short = known ? [v.brand, v.model].filter(Boolean).join(' ') : v?.plate ? 'Patente guardada' : 'Agregar mi vehículo';
      b.replaceChildren(v?.plate ? plateTag(v) : svg('car'), ' ', el('span', { class: 'cab-vehiculo-texto', text: short }));
      b.classList.toggle('con-vehiculo', !!v); b.setAttribute('aria-label', v ? [v.plate && plate.pretty(v.plate), short].filter(Boolean).join(' ') + '. Cambiar mi vehículo' : 'Agregar mi vehículo');
    }
    for (const bar of document.querySelectorAll('[data-sm-vehicle-bar]')) {
      bar.classList.toggle('con-vehiculo', !!v);
      if (v) bar.replaceChildren(plateTag(v) || svg('car'), el('strong', { text: known ? vehicle.label(v) : 'Patente guardada' }), el('button', { type: 'button', class: 'enlace', text: 'Cambiar', onclick: () => openVehicle() }));
      else bar.replaceChildren( // en teléfono basta un botón: el formulario completo se abre encima
        el('button', { type: 'button', class: 'mi-vehiculo-boton', onclick: () => openVehicle() }, svg('car'), 'Mi vehículo'),
        plateForm({ id: 'barraPatente', source: 'tienda', button: 'Usar', quiet: true, label: 'Revisa compatibilidad por patente', onDone: r => { if (!r.found) openVehicle({ note: r.message }); } }));
    }
  }

  /* ---------- Íconos ---------- */
  const ICONS = {
    home: '<path d="M3 11 12 3l9 8v10h-6v-6H9v6H3z"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
    quote: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 12h2m3 0h2m3 0h0"/>',
    cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.6 12.2h11.6L21 7H6"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a8 8 0 0 1 16 0v1"/>',
    car: '<path d="M5 16h14M3 16v-3l2-5a2 2 0 0 1 2-1h10a2 2 0 0 1 2 1l2 5v3"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
    heart: '<path d="M12 20s-7-4.4-9-9a4.8 4.8 0 0 1 9-3 4.8 4.8 0 0 1 9 3c-2 4.6-9 9-9 9Z"/>',
    close: '<path d="m5 5 14 14M19 5 5 19"/>',
    grid: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
    wa: '<path d="M4 20l1.3-4A8 8 0 1 1 8 19z"/><path d="M9 9c0 3 3 6 6 6l1-1.5-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2z"/>'
  };
  const svg = (name, size = 22) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICONS[name] || ''; return s; };

  /* ---------- Barra inferior móvil ---------- */
  function bottomNav() {
    const page = document.body.dataset.page;
    if (!['home', 'store', 'info', 'sistema', 'cuenta'].includes(page) || document.querySelector('.sm2-bottom-nav')) return;
    const cartCount = () => { const c = read(KEYS.cart, {}); return Object.values(c && typeof c === 'object' ? c : {}).reduce((n, q) => n + (Number.isInteger(q) ? q : 0), 0); };
    const badge = el('span', { class: 'sm2-bn-badge', 'aria-hidden': 'true' });
    const cartLabel = el('span', { class: 'solo-lector' });
    const paint = () => { const n = cartCount(); badge.textContent = n > 99 ? '99+' : String(n); badge.hidden = !n; cartLabel.textContent = n ? `, ${n} ${n === 1 ? 'producto' : 'productos'}` : ', vacío'; };
    const item = (href, icon, label, current, extra) => el('a', { href, class: 'sm2-bn-item', 'aria-current': current ? 'page' : null }, svg(icon), el('span', { text: label }), ...(extra || []));
    const nav = el('nav', { class: 'sm2-bottom-nav', 'aria-label': 'Accesos rápidos' },
      item('index.html', 'home', 'Inicio', page === 'home'),
      item('tienda.html', 'grid', 'Catálogo', page === 'store'),
      item('index.html#cotizar', 'quote', 'Cotizar', false),
      item('#carrito', 'cart', 'Carrito', false, [badge, cartLabel]),
      item('cuenta.html', 'user', 'Cuenta', page === 'cuenta'));
    nav.querySelector('a[href="#carrito"]').addEventListener('click', e => {
      e.preventDefault();
      const open = document.getElementById('cartOpen');
      if (open && document.getElementById('cartPanel')) open.click(); else location.href = 'tienda.html#carrito';
    });
    document.body.append(nav); document.body.classList.add('sm2-has-bottom-nav');
    paint();
    addEventListener('storage', e => { if (e.key === KEYS.cart) paint(); });
    document.addEventListener('sm:cart', paint);
    // En móvil, la burbuja de WhatsApp se aparta mientras el cliente desplaza hacia abajo y vuelve al detenerse.
    let lastY = scrollY, idle;
    addEventListener('scroll', () => {
      const down = scrollY > lastY + 4; lastY = scrollY;
      if (down) document.body.classList.add('sm2-scrolling-down');
      clearTimeout(idle); idle = setTimeout(() => document.body.classList.remove('sm2-scrolling-down'), 900);
    }, { passive: true });
    if (location.hash === '#carrito') setTimeout(() => document.getElementById('cartOpen')?.click(), 400);
  }
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Toast reutilizable ---------- */
  let toastTimer;
  function toast(msg) {
    let n = document.getElementById('toast');
    if (!n) { n = el('div', { id: 'toast', class: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(n); }
    n.textContent = msg; n.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => n.classList.remove('show'), 3200);
  }

  /* ---------- Transición suave de tema ---------- */
  function smoothTheme() {
    if (reduced()) return;
    const t = document.getElementById('themeToggle'); if (!t) return;
    t.addEventListener('click', () => { document.documentElement.classList.add('sm2-theme-anim'); setTimeout(() => document.documentElement.classList.remove('sm2-theme-anim'), 450); }, true);
  }

  window.addEventListener('storage', e => {
    if (e.key === KEYS.vehicle || e.key === null) { ++vehicleRevision; emit('sm:vehicle', vehicle.get()); }
  });
  window.SM = { plate, vehicle, openVehicle, identify, lookupPlate, plateTag, plateForm, track, wa, searchCandidates, isTerm, deaccent, history, favs, compare, toast, money, el, svg, read, write, supa, accountSession };
  function init() {
    renderVehicleBars(); bottomNav(); smoothTheme(); document.addEventListener('sm:vehicle', renderVehicleBars);
    document.addEventListener('click', e => { if (e.target.closest?.('[data-vehiculo-boton]')) openVehicle(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
