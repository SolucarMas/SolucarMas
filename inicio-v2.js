/* SOLUCAR MÁS · Portada v2: buscador central, patente rápida, categorías reales,
   productos del catálogo y asistente guiado por reglas (no es IA). Requiere app.js y solucar-v2.js. */
'use strict';
(() => {
  const SM = window.SM;
  const q = s => document.querySelector(s);
  const CAT_ICONS = [
    [/fren/i, 'brake'], [/filtr/i, 'filter'], [/lubric|aceite/i, 'oil'], [/ilumin|ampoll|luz/i, 'light'],
    [/limpia|plumill/i, 'wiper'], [/refrig|radiad/i, 'drop'], [/bater|eléctr|electr/i, 'bolt'], [/motor|correa|distrib/i, 'gear'],
    [/suspens|direcc/i, 'spring'], [/transmis|embrag/i, 'gear'], [/neum|rueda/i, 'wheel'], [/accesor|mantenc|herram/i, 'tool']
  ];
  const PATHS = {
    brake: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/>',
    filter: '<rect x="6" y="3" width="12" height="18" rx="3"/><path d="M9 7h6M9 11h6M9 15h6"/>',
    oil: '<path d="M8 3h8v3H8zM7 6h10l2 4v11H5V10l2-4Z"/><path d="M12 11c-1.5 2-2 3-2 4a2 2 0 0 0 4 0c0-1-.5-2-2-4Z"/>',
    light: '<path d="M9 18h6m-5 3h4M8 15a7 7 0 1 1 8 0l-1 3H9l-1-3Z"/>',
    wiper: '<path d="M3 19c7-13 11-13 18 0M5 17l14-9"/>',
    drop: '<path d="M12 3c-4 5-6 8-6 11a6 6 0 0 0 12 0c0-3-2-6-6-11Z"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9 7 7m10 10 2.1 2.1M4.9 19.1 7 17m10-10 2.1-2.1"/>',
    spring: '<path d="M7 4h10M7 20h10M8 7l8 2-8 2 8 2-8 2 8 2"/>',
    wheel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6M12 15v6M3 12h6M15 12h6"/>',
    tool: '<path d="M14 6a4 4 0 0 0 5 5l-9 9a2 2 0 0 1-3-3l9-9a4 4 0 0 1-2-2Z"/>',
    box: '<path d="m12 2 9 5-9 5-9-5 9-5Zm-9 5v10l9 5 9-5V7M12 12v10"/>'
  };
  const iconFor = name => { const m = CAT_ICONS.find(([re]) => re.test(name)); return PATHS[m ? m[1] : 'box']; };
  let realCategories = [];

  /* Patente rápida desde la portada */
  function heroPlate() {
    const form = q('#heroPlateForm'), input = q('#heroPlate'); if (!form || !input) return;
    input.addEventListener('input', () => { input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); input.setCustomValidity(''); });
    const v = SM?.vehicle.get(); if (v?.plate) input.value = v.plate;
    form.addEventListener('submit', e => {
      e.preventDefault();
      const p = SM ? SM.plate.normalize(input.value) : input.value;
      if (!/^[A-Z0-9]{6}$/.test(p)) { input.setCustomValidity('Escribe una patente chilena válida, como BBBB12 o AB1234.'); input.reportValidity(); return; }
      SM?.track('quote_start', { source: 'hero' });
      const target = q('#quotePlate');
      if (target) { target.value = p; target.dispatchEvent(new Event('input', { bubbles: true })); target.dispatchEvent(new Event('blur')); }
      const sec = q('#cotizar'); sec?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      history.replaceState(null, '', '#cotizar');
      setTimeout(() => q('#quoteDescription')?.focus({ preventScroll: true }), 450);
    });
  }

  /* Buscador central con sugerencias en vivo */
  function heroSearch() {
    const input = q('#heroSearch'); if (!input || typeof setupSuggestions !== 'function') return;
    setupSuggestions(input, {
      live: true, categories: () => realCategories,
      onPick: term => { location.href = 'tienda.html?q=' + encodeURIComponent(term); },
      onCategory: c => { location.href = 'tienda.html?categoria=' + encodeURIComponent(c); }
    });
    input.form.addEventListener('submit', () => { const t = input.value.trim(); if (t) SM?.history.add(t); });
  }

  /* Categorías reales (solo las que entrega el catálogo público) */
  async function categories() {
    const box = q('#homeCategories'); if (!box || typeof catalogRequest !== 'function') return;
    try {
      const cats = await catalogRequest('rpc/sm_categories_public_v2', {});
      realCategories = (Array.isArray(cats) ? cats : []).filter(c => typeof c === 'string' && c.trim()).slice(0, 18);
      if (!realCategories.length) return;
      box.replaceChildren(...realCategories.map(c => {
        const a = document.createElement('a'); a.className = 'sm2-cat'; a.href = 'tienda.html?categoria=' + encodeURIComponent(c);
        const i = document.createElement('span'); i.className = 'sm2-cat-icon'; i.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + iconFor(c) + '</svg>';
        const t = document.createElement('span'); t.textContent = c; a.append(i, t); return a;
      }));
      q('#categorias').hidden = false;
      buildAssistant(); // el asistente sugiere solo categorías existentes
    } catch (e) { console.warn('Categorías portada:', e); }
  }

  /* Productos reales del catálogo (primera página del buscador, sin inventar destacados) */
  async function featured() {
    const box = q('#homeFeatured'); if (!box || typeof catalogRequest !== 'function') return;
    try {
      const r = await catalogRequest('rpc/sm_catalog_fitment_v3', { p_query: '', p_category: '', p_offset: 0, p_brand: '', p_model: '', p_year: null, p_engine: '' });
      const items = (Array.isArray(r?.items) ? r.items : []).filter(validCatalogItem).map(mapProduct).filter(p => !p.quoteOnly).slice(0, 4);
      if (!items.length) return;
      box.replaceChildren(...items.map(p => {
        const card = document.createElement('article'); card.className = 'sm2-feat';
        const link = document.createElement('a'); link.href = 'tienda.html?producto=' + encodeURIComponent(p.id); link.className = 'sm2-feat-link';
        const img = document.createElement('img'); img.src = photoForProduct(p); img.alt = p.name; img.loading = 'lazy'; img.width = 300; img.height = 225;
        const cat = document.createElement('small'); cat.textContent = p.category;
        const h = document.createElement('h3'); h.textContent = p.name;
        link.append(img, cat, h);
        const foot = document.createElement('div'); foot.className = 'sm2-feat-foot';
        const price = document.createElement('strong'); price.textContent = money(p.price);
        const add = document.createElement('button'); add.type = 'button'; add.className = 'button button-primary'; add.textContent = 'Agregar';
        add.setAttribute('aria-label', 'Agregar al carrito: ' + p.name);
        add.addEventListener('click', () => { cartProducts.set(p.id, p); addToCart(p.id); });
        foot.append(price, add); card.append(link, foot); return card;
      }));
      q('#destacados').hidden = false;
    } catch (e) { console.warn('Productos portada:', e); }
  }

  /* Asistente guiado (reglas predefinidas) */
  const SYSTEMS = [
    { id: 'frenos', label: 'Frenos', hint: 'Pastillas, discos, líquido de frenos', cat: /fren/i, safety: true },
    { id: 'mantencion', label: 'Mantención y filtros', hint: 'Aceite, filtros, refrigerante', cat: /filtr|lubric|refrig/i },
    { id: 'luces', label: 'Luces', hint: 'Ampolletas, ópticos, focos', cat: /ilumin/i },
    { id: 'motor', label: 'Motor', hint: 'Correas, bujías, empaquetaduras', cat: /motor|correa/i },
    { id: 'suspension', label: 'Suspensión y dirección', hint: 'Amortiguadores, rótulas, terminales', cat: /suspens|direcc/i, safety: true },
    { id: 'electrico', label: 'Sistema eléctrico', hint: 'Batería, alternador, sensores', cat: /bater|eléctr|electr/i },
    { id: 'transmision', label: 'Transmisión y embrague', hint: 'Embrague, rodamientos', cat: /transmis|embrag/i },
    { id: 'otro', label: 'Otro / no estoy seguro', hint: 'Cuéntanos con tus palabras', cat: null }
  ];
  const state = { step: 0, system: null, name: '', code: '', photo: 'no' };
  let app, userStep = false;
  function buildAssistant() {
    app = q('#assistantApp'); if (!app) return;
    if (!app.dataset.bound) { app.dataset.bound = '1'; app.addEventListener('click', e => { if (e.target.closest('button')) userStep = true; }, true); }
    render();
  }
  function stepHead(n, title) {
    const h = document.createElement('div'); h.className = 'sm2-as-head';
    const s = document.createElement('span'); s.textContent = 'Paso ' + n + ' de 4';
    const t = document.createElement('h3'); t.textContent = title; t.tabIndex = -1;
    const bar = document.createElement('div'); bar.className = 'sm2-as-bar'; bar.style.setProperty('--p', (n / 4 * 100) + '%');
    h.append(s, t, bar); return h;
  }
  function nav(backTo, nextLabel, onNext) {
    const d = document.createElement('div'); d.className = 'sm2-actions';
    if (backTo != null) { const b = document.createElement('button'); b.type = 'button'; b.className = 'button button-outline'; b.textContent = 'Atrás'; b.onclick = () => { state.step = backTo; render(); }; d.append(b); }
    if (onNext) { const n = document.createElement('button'); n.type = 'button'; n.className = 'button button-primary'; n.textContent = nextLabel; n.onclick = onNext; d.append(n); }
    return d;
  }
  function render() {
    if (!app) return;
    app.replaceChildren();
    const v = SM?.vehicle.get();
    if (state.step === 0) {
      app.append(stepHead(1, '¿Cuál es tu vehículo?'));
      const p = document.createElement('p'); p.className = 'sm2-help';
      p.textContent = v ? 'Usaremos tu vehículo guardado: ' + SM.vehicle.label(v, true) + '.' : 'Opcional, pero nos ayuda a orientarte. Se guarda solo en este navegador.';
      const b = document.createElement('button'); b.type = 'button'; b.className = 'button button-outline'; b.textContent = v ? 'Cambiar vehículo' : 'Indicar mi vehículo'; b.onclick = () => SM?.openVehicle();
      app.append(p, b, nav(null, v ? 'Continuar' : 'Continuar sin vehículo', () => { state.step = 1; render(); }));
    } else if (state.step === 1) {
      app.append(stepHead(2, '¿Qué sistema o componente necesitas revisar?'));
      const g = document.createElement('div'); g.className = 'sm2-as-options'; g.setAttribute('role', 'group'); g.setAttribute('aria-label', 'Sistemas del vehículo');
      for (const s of SYSTEMS) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'sm2-as-option'; b.setAttribute('aria-pressed', String(state.system?.id === s.id));
        const t = document.createElement('strong'); t.textContent = s.label; const h = document.createElement('small'); h.textContent = s.hint; b.append(t, h);
        b.onclick = () => { state.system = s; state.step = 2; SM?.track('assistant_system', { system: s.id }); render(); };
        g.append(b);
      }
      app.append(g, nav(0));
    } else if (state.step === 2) {
      app.append(stepHead(3, '¿Conoces el nombre o código del repuesto?'));
      const f = (id, label, ph, val, key) => { const l = document.createElement('label'); l.className = 'sm2-field'; const s = document.createElement('span'); s.textContent = label; const i = document.createElement('input'); i.id = id; i.placeholder = ph; i.maxLength = 120; i.value = val; i.oninput = () => { state[key] = i.value; }; l.append(s, i); return l; };
      const box = document.createElement('div'); box.className = 'sm2-grid2';
      box.append(f('asName', 'Nombre del repuesto (si lo sabes)', 'Ej.: pastillas delanteras', state.name, 'name'), f('asCode', 'Código o número de pieza (si lo tienes)', 'Ej.: OEM 04465-0D090', state.code, 'code'));
      const ph = document.createElement('fieldset'); ph.className = 'sm2-as-photo'; const lg = document.createElement('legend'); lg.textContent = '¿Tienes una fotografía de la pieza?'; ph.append(lg);
      for (const [val, txt] of [['si', 'Sí, puedo enviarla por WhatsApp'], ['no', 'No por ahora']]) { const l = document.createElement('label'); const r = document.createElement('input'); r.type = 'radio'; r.name = 'asPhoto'; r.value = val; r.checked = state.photo === val; r.onchange = () => { state.photo = val; }; l.append(r, document.createTextNode(' ' + txt)); ph.append(l); }
      app.append(box, ph, nav(1, 'Ver resultado', () => { state.step = 3; render(); }));
    } else {
      const s = state.system || SYSTEMS.at(-1);
      app.append(stepHead(4, 'Esto es lo que te recomendamos'));
      if (s.safety) { const w = document.createElement('p'); w.className = 'sm2-safety'; w.setAttribute('role', 'note'); w.textContent = 'Frenos, dirección y suspensión afectan tu seguridad. Si notas ruidos, vibraciones o pérdida de eficacia, evita conducir y solicita una revisión mecánica profesional. No podemos diagnosticar fallas a distancia.'; app.append(w); }
      const cats = s.cat ? realCategories.filter(c => s.cat.test(c)) : [];
      const list = document.createElement('div'); list.className = 'sm2-actions';
      if (cats.length) {
        const p = document.createElement('p'); p.textContent = 'Categorías del catálogo relacionadas:'; app.append(p);
        for (const c of cats) { const a = document.createElement('a'); a.className = 'button button-outline'; a.href = 'tienda.html?categoria=' + encodeURIComponent(c) + (state.name ? '&q=' + encodeURIComponent(state.name) : ''); a.textContent = c; list.append(a); }
        app.append(list);
      } else {
        const p = document.createElement('p'); p.textContent = 'No tenemos una categoría publicada para este sistema. Nuestro equipo puede buscar la pieza por ti.'; app.append(p);
      }
      const summary = [v ? 'Vehículo: ' + SM.vehicle.label(v, true) : '', 'Sistema: ' + s.label, state.name ? 'Repuesto: ' + state.name : '', state.code ? 'Código: ' + state.code : '', state.photo === 'si' ? 'Tengo una foto de la pieza.' : ''].filter(Boolean).join('. ');
      const pre = document.createElement('p'); pre.className = 'sm2-as-summary'; pre.textContent = summary + '.'; app.append(pre);
      const next = document.createElement('div'); next.className = 'sm2-actions';
      const quote = document.createElement('button'); quote.type = 'button'; quote.className = 'button button-primary'; quote.textContent = 'Pasar a cotización';
      quote.onclick = () => {
        const d = q('#quoteDescription'); if (d) d.value = ('Solicitud desde el asistente. ' + summary + '.').slice(0, 2000);
        if (v?.plate && q('#quotePlate') && !q('#quotePlate').value) { q('#quotePlate').value = v.plate; q('#quotePlate').dispatchEvent(new Event('input', { bubbles: true })); }
        SM?.track('assistant_to_quote', { system: s.id });
        q('#cotizar')?.scrollIntoView({ behavior: 'smooth' }); setTimeout(() => q('#quotePlate')?.focus({ preventScroll: true }), 400);
      };
      const wa = document.createElement('a'); wa.className = 'button button-outline'; wa.target = '_blank'; wa.rel = 'noopener noreferrer'; wa.textContent = 'Enviar por WhatsApp';
      wa.href = SM ? SM.wa.url('Hola Solucar Más. Necesito ayuda para encontrar un repuesto. ' + summary + '.') : 'https://wa.me/56922524480';
      wa.dataset.waSource = 'asistente';
      const again = document.createElement('button'); again.type = 'button'; again.className = 'sm2-link'; again.textContent = 'Empezar de nuevo'; again.onclick = () => { Object.assign(state, { step: 0, system: null, name: '', code: '', photo: 'no' }); render(); };
      next.append(quote, wa, again); app.append(next);
    }
    const h = app.querySelector('h3'); if (h && userStep) h.focus({ preventScroll: true }); userStep = false;
  }
  document.addEventListener('sm:vehicle', () => { if (app && state.step === 0) render(); });

  /* Enlaces que preseleccionan el motivo del formulario de contacto */
  document.addEventListener('click', e => { const a = e.target.closest('a[data-motivo]'); if (!a) return; const sel = q('#contactSubject'); if (sel) sel.value = a.dataset.motivo; });

  function init() { heroPlate(); heroSearch(); buildAssistant(); categories(); featured(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
