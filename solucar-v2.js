/* SOLUCAR MÁS · Módulo compartido v2 (2026-12-06)
   Mi vehículo, barra inferior móvil, WhatsApp contextual, historial de búsqueda,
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
  const vehicle = {
    get() {
      const v = read(KEYS.vehicle, null);
      if (!v || typeof v !== 'object') return null;
      const out = { plate: plate.normalize(v.plate), brand: clean(v.brand, 60), model: clean(v.model, 60), year: /^\d{4}$/.test(String(v.year)) ? Number(v.year) : null, engine: clean(v.engine, 60) };
      return out.brand || out.model || out.plate ? out : null;
    },
    set(v) { write(KEYS.vehicle, { plate: plate.normalize(v.plate), brand: clean(v.brand, 60), model: clean(v.model, 60), year: v.year ? Number(v.year) : null, engine: clean(v.engine, 60), savedAt: Date.now() }); emit('sm:vehicle', vehicle.get()); },
    clear() { try { localStorage.removeItem(KEYS.vehicle); } catch {} emit('sm:vehicle', null); },
    label(v = vehicle.get(), withPlate = false) {
      if (!v) return '';
      const main = [v.brand, v.model, v.year].filter(Boolean).join(' ');
      const extra = v.engine ? ' ' + v.engine : '';
      const pl = withPlate && v.plate ? ` (patente ${plate.pretty(v.plate)})` : '';
      return (main + extra || (v.plate ? 'Patente ' + plate.pretty(v.plate) : '')) + (main ? pl : '');
    }
  };
  const emit = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));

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

  /* ---------- Diálogo «Mi vehículo» ---------- */
  let vDialog;
  function vehicleDialog() {
    if (vDialog) return vDialog;
    const v = vehicle.get() || {};
    const f = (id, label, attrs) => el('label', { class: 'sm2-field', for: id }, el('span', { text: label }), el('input', { id, ...attrs }));
    const status = el('p', { class: 'sm2-help', role: 'status', 'aria-live': 'polite' });
    const accountBox = el('label', { class: 'sm2-check', hidden: true }, el('input', { type: 'checkbox', id: 'smVehAccount' }), el('span', { text: 'Guardar también en mi cuenta (podrás verlo en «Mis vehículos»).' }));
    const form = el('form', { class: 'sm2-veh-form', method: 'dialog' },
      el('div', { class: 'sm2-dialog-head' }, el('h2', { id: 'smVehTitle', text: 'Mi vehículo' }), el('button', { type: 'button', class: 'sm2-x', 'aria-label': 'Cerrar', text: '×', onclick: () => vDialog.close() })),
      el('p', { class: 'sm2-help', text: 'Guardamos estos datos solo en este navegador para orientar tu búsqueda. No es obligatorio y puedes borrarlos cuando quieras.' }),
      el('div', { class: 'sm2-grid2' },
        f('smVehPlate', 'Patente (opcional)', { maxlength: 8, autocapitalize: 'characters', autocomplete: 'off', placeholder: 'Ej.: BBBB12', value: v.plate || '' }),
        f('smVehBrand', 'Marca', { maxlength: 60, placeholder: 'Ej.: Toyota', value: v.brand || '', autocomplete: 'off', required: true }),
        f('smVehModel', 'Modelo', { maxlength: 60, placeholder: 'Ej.: Yaris', value: v.model || '', autocomplete: 'off' }),
        f('smVehYear', 'Año', { type: 'number', min: 1950, max: new Date().getFullYear() + 1, inputmode: 'numeric', placeholder: 'Ej.: 2019', value: v.year || '' }),
        f('smVehEngine', 'Motor (opcional)', { maxlength: 60, placeholder: 'Ej.: 1.5 bencina', value: v.engine || '', autocomplete: 'off' })),
      accountBox, status,
      el('div', { class: 'sm2-actions' },
        el('button', { type: 'submit', class: 'button button-primary', text: 'Guardar vehículo' }),
        el('button', { type: 'button', class: 'button button-outline sm2-danger', text: 'Eliminar vehículo', onclick: () => { vehicle.clear(); vDialog.close(); toast('Vehículo eliminado de este navegador.'); } })));
    const plateInput = form.querySelector('#smVehPlate');
    plateInput.addEventListener('input', () => { const pos = plateInput.selectionStart; plateInput.value = plateInput.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); try { plateInput.setSelectionRange(pos, pos); } catch {} });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const data = { plate: plateInput.value, brand: form.querySelector('#smVehBrand').value, model: form.querySelector('#smVehModel').value, year: form.querySelector('#smVehYear').value, engine: form.querySelector('#smVehEngine').value };
      const y = form.querySelector('#smVehYear');
      if (data.plate && !plate.kind(plate.normalize(data.plate))) { status.textContent = 'Revisa la patente: usa 6 caracteres, por ejemplo BBBB12 o AB1234.'; plateInput.focus(); return; }
      if (y.value && !y.checkValidity()) { status.textContent = 'Revisa el año.'; y.focus(); return; }
      vehicle.set(data); track('vehicle_saved', { has_year: !!data.year });
      if (form.querySelector('#smVehAccount').checked) await saveToAccount(vehicle.get(), status);
      vDialog.close(); toast('Vehículo guardado: ' + vehicle.label());
    });
    vDialog = el('dialog', { class: 'sm2-dialog', 'aria-labelledby': 'smVehTitle' }, form);
    vDialog.addEventListener('click', e => { if (e.target === vDialog) vDialog.close(); });
    document.body.append(vDialog);
    accountSession().then(s => { if (s) accountBox.hidden = false; });
    return vDialog;
  }
  function openVehicle() {
    const d = vehicleDialog(); const v = vehicle.get() || {};
    for (const [id, val] of [['#smVehPlate', v.plate], ['#smVehBrand', v.brand], ['#smVehModel', v.model], ['#smVehYear', v.year], ['#smVehEngine', v.engine]]) d.querySelector(id).value = val || '';
    d.showModal(); d.querySelector('#smVehBrand').focus();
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

  /* ---------- Barra «Mi vehículo» ---------- */
  function renderVehicleBars() {
    const v = vehicle.get();
    for (const bar of document.querySelectorAll('[data-sm-vehicle-bar]')) {
      bar.replaceChildren();
      if (v) {
        bar.classList.add('has-vehicle');
        bar.append(
          el('span', { class: 'sm2-veh-icon', 'aria-hidden': 'true' }, svg('car')),
          el('span', { class: 'sm2-veh-text' }, el('small', { text: 'Estás buscando repuestos para tu vehículo' }), el('strong', { text: vehicle.label(v, true) })),
          el('button', { type: 'button', class: 'sm2-link', text: 'Cambiar', onclick: openVehicle }));
      } else {
        bar.classList.remove('has-vehicle');
        bar.append(
          el('span', { class: 'sm2-veh-icon', 'aria-hidden': 'true' }, svg('car')),
          el('span', { class: 'sm2-veh-text' }, el('strong', { text: 'Agrega tu vehículo' }), el('small', { text: 'Te ayudamos a orientar la búsqueda. Es opcional.' })),
          el('button', { type: 'button', class: 'sm2-chip-btn', text: 'Agregar', onclick: openVehicle }));
      }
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
    compare: '<path d="M8 3v18M16 3v18M3 8h5M16 16h5"/>',
    wa: '<path d="M4 20l1.3-4A8 8 0 1 1 8 19z"/><path d="M9 9c0 3 3 6 6 6l1-1.5-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2z"/>'
  };
  const svg = (name, size = 22) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICONS[name] || ''; return s; };

  /* ---------- Barra inferior móvil ---------- */
  function bottomNav() {
    const page = document.body.dataset.page;
    if (!['home', 'store', 'info'].includes(page) || document.querySelector('.sm2-bottom-nav')) return;
    const cartCount = () => { const c = read(KEYS.cart, {}); return Object.values(c && typeof c === 'object' ? c : {}).reduce((s, n) => s + (Number.isInteger(n) ? n : 0), 0); };
    const badge = el('span', { class: 'sm2-bn-badge', 'aria-hidden': 'true' });
    const cartLabel = el('span', { class: 'sm2-sr' });
    const paint = () => { const n = cartCount(); badge.textContent = n > 99 ? '99+' : String(n); badge.hidden = !n; cartLabel.textContent = n ? `, ${n} productos` : ', vacío'; };
    const item = (href, icon, label, current, extra) => el('a', { href, class: 'sm2-bn-item', 'aria-current': current ? 'page' : null }, svg(icon), el('span', { text: label }), ...(extra || []));
    const nav = el('nav', { class: 'sm2-bottom-nav', 'aria-label': 'Accesos rápidos' },
      item('index.html', 'home', 'Inicio', page === 'home' && !location.hash),
      item('tienda.html#buscar', 'search', 'Buscar', page === 'store'),
      item('index.html#cotizar', 'quote', 'Cotizar', false),
      item('#carrito', 'cart', 'Carrito', false, [badge, cartLabel]),
      item('cuenta.html', 'user', 'Cuenta', false));
    nav.querySelector('a[href="#carrito"]').addEventListener('click', e => {
      e.preventDefault();
      const open = document.getElementById('cartOpen');
      if (open && document.getElementById('cartPanel')) open.click(); else location.href = 'tienda.html#carrito';
    });
    nav.querySelector('a[href="tienda.html#buscar"]').addEventListener('click', e => {
      const box = document.getElementById('storeSearch') || document.getElementById('heroSearch');
      if (box) { e.preventDefault(); box.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }); box.focus({ preventScroll: true }); }
    });
    document.body.append(nav); document.body.classList.add('sm2-has-bottom-nav');
    paint();
    addEventListener('storage', e => { if (e.key === KEYS.cart) paint(); });
    const b = document.getElementById('cartBadge'); if (b) new MutationObserver(paint).observe(b, { childList: true, characterData: true, subtree: true });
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

  window.SM = { plate, vehicle, openVehicle, track, wa, searchCandidates, deaccent, history, favs, compare, toast, money, el, svg, read, write, supa, accountSession };
  function init() { renderVehicleBars(); bottomNav(); smoothTheme(); document.addEventListener('sm:vehicle', renderVehicleBars); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
