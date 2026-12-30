/* SOLUCAR MÁS · Portada (rediseño 30-12-2026)
   Patente del hero, precios en vivo del despiece, ayuda para elegir (reglas predefinidas, no es IA)
   y contacto directo. El catálogo de la portada vive en catalogo.js. Requiere app.js y solucar-v2.js. */
'use strict';
(() => {
  const SM = window.SM; if (!SM) return;
  const q = s => document.querySelector(s), el = SM.el;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const go = (sel, focus) => { q(sel)?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth' }); if (focus) setTimeout(() => q(focus)?.focus({ preventScroll: true }), reduced() ? 0 : 450); };
  const button = (text, primary, onclick, attrs = {}) => el('button', { type: 'button', class: 'button ' + (primary ? 'button-primary' : 'button-outline'), text, onclick, ...attrs });

  /* ---------- Patente: identifica el vehículo y ofrece dos caminos claros ----------
     Ver repuestos del catálogo para ese vehículo o cotizar con la patente. */
  function goQuote(p) {
    SM.track('quote_start', { source: 'hero' });
    const target = q('#quotePlate');
    if (target) { target.value = p; target.dispatchEvent(new Event('input', { bubbles: true })); target.dispatchEvent(new Event('blur')); }
    history.replaceState(null, '', '#cotizar'); go('#cotizar', '#quoteDescription');
  }
  function heroPlate() {
    const form = q('#heroPlateForm'), input = q('#heroPlate'), out = q('#heroPlateResult'); if (!form || !input || !out) return;
    const submit = form.querySelector('[type=submit]');
    input.addEventListener('input', () => { input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); input.setCustomValidity(''); input.removeAttribute('aria-invalid'); });
    const reset = () => { form.classList.remove('con-resultado'); out.hidden = true; out.replaceChildren(); };
    function render(p, v, note) {
      const known = !!(v && (v.brand || v.model)), actions = el('div', { class: 'sm3-result-actions' });
      if (v?.brand) actions.append(el('a', { class: 'button button-primary', href: 'tienda.html?vehiculo=1', text: 'Ver repuestos para mi vehículo', onclick: () => SM.track('plate_to_store', {}) }));
      actions.append(button('Cotizar con mi patente', !v?.brand, () => goQuote(p)));
      if (!v?.brand) actions.append(button('Indicar marca y modelo', false, () => SM.openVehicle({ manual: true })));
      out.replaceChildren(
        el('p', { class: 'resultado-vehiculo' }, SM.plateTag({ plate: p }), el('strong', { text: known ? SM.vehicle.label(v) : 'Patente guardada' })),
        el('p', { class: 'resultado-nota', text: note }), actions,
        el('button', { type: 'button', class: 'enlace', text: 'Usar otra patente', onclick: () => { reset(); input.select(); input.focus(); } }));
      out.hidden = false; out.removeAttribute('aria-busy'); form.classList.add('con-resultado');
    }
    function saved() {
      const v = SM.vehicle.get(); if (!v?.plate) { if (form.classList.contains('con-resultado')) reset(); return; }
      input.value = v.plate; render(v.plate, v, v.brand ? 'Tu vehículo guardado en este navegador.' : 'Tu patente guardada en este navegador.');
    }
    saved(); let busy = false;
    document.addEventListener('sm:vehicle', () => { if (!busy) saved(); });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const p = SM.plate.normalize(input.value);
      if (!/^[A-Z0-9]{6}$/.test(p)) { input.setCustomValidity('Escribe una patente chilena válida, como BBBB12 o AB1234.'); input.setAttribute('aria-invalid', 'true'); input.reportValidity(); return; }
      input.value = p; busy = submit.disabled = true;
      out.hidden = false; out.setAttribute('aria-busy', 'true'); out.replaceChildren(el('p', { class: 'resultado-nota', text: 'Identificando tu vehículo con la patente…' }));
      const r = await SM.identify(p, { source: 'hero', valid: () => input.value === p });
      busy = submit.disabled = false; out.removeAttribute('aria-busy');
      if (!r) { reset(); return; } // el cliente cambió la patente mientras se consultaba
      render(p, r.vehicle, r.message); out.querySelector('.button-primary')?.focus({ preventScroll: true });
    });
  }

  /* ---------- Despiece: nombre y precio vigentes de los productos fotografiados ----------
     Si un producto ya no está publicado, su foto queda como acceso a la búsqueda, sin precio. */
  async function heroParts() {
    const parts = [...document.querySelectorAll('.pieza[data-pieza]')]; if (!parts.length || typeof catalogRequest !== 'function') return;
    try {
      const data = await catalogRequest('store_products?select=id,name,category,details,price_clp,image_path,active&active=eq.true&id=in.(' + parts.map(a => a.dataset.pieza).join(',') + ')');
      const list = remember((Array.isArray(data) ? data : []).filter(validProduct).map(mapProduct));
      for (const a of parts) {
        const p = list.find(x => x.id === a.dataset.pieza); if (!p) continue;
        const price = a.querySelector('.pieza-precio'); price.textContent = SM.money(p.price); price.hidden = false;
        a.href = 'tienda.html?producto=' + encodeURIComponent(p.id);
        a.addEventListener('click', e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); SM.track('hero_part', { product_id: p.id }); openProduct(p.id); });
      }
    } catch (e) { console.warn('Precios de portada:', e); }
  }
  /* El engranaje gira un poco al desplazarse, como en el logo. */
  function heroGear() {
    const gear = q('.engranaje'); if (!gear || reduced()) return;
    let wait = false; addEventListener('scroll', () => { if (wait || scrollY > innerHeight) return; wait = true; requestAnimationFrame(() => { gear.style.setProperty('--giro', (scrollY * .06).toFixed(2) + 'deg'); wait = false; }); }, { passive: true });
  }

  /* ---------- Ayuda para elegir (reglas predefinidas: no es IA ni diagnóstico) ---------- */
  const SYSTEMS = [
    { id: 'frenos', label: 'Frenos', hint: 'Pastillas, discos, líquido', cat: /fren/i, safety: true },
    { id: 'mantencion', label: 'Mantención y filtros', hint: 'Aceite, filtros, refrigerante', cat: /filtr|lubric|refrig/i, icon: 'filtro' },
    { id: 'luces', label: 'Luces', hint: 'Ampolletas, ópticos, focos', cat: /ilumin/i },
    { id: 'motor', label: 'Motor', hint: 'Correas, bujías, empaquetaduras', cat: /motor|correa/i },
    { id: 'suspension', label: 'Suspensión y dirección', hint: 'Amortiguadores, rótulas', cat: /suspens|direcc/i, safety: true },
    { id: 'electrico', label: 'Sistema eléctrico', hint: 'Batería, alternador, sensores', cat: /bater|eléctr|electr/i },
    { id: 'transmision', label: 'Transmisión y embrague', hint: 'Embrague, rodamientos', cat: /transmis|embrag/i },
    { id: 'otro', label: 'Otro o no estoy seguro', hint: 'Cuéntanos con tus palabras', cat: null, icon: 'caja' }
  ];
  const SYMPTOMS = ['Hace ruido al frenar', 'No parte', 'Se calienta', 'Tengo una luz quemada', 'El volante vibra', 'Se va hacia un lado', 'Cuesta pasar los cambios', 'Le toca mantención'];
  const EMPTY = { step: 1, system: null, name: '', code: '', photo: 'no', free: '' };
  const state = { ...EMPTY };
  let app, userStep = false;
  const step = n => { state.step = n; render(); };
  const drawing = (name, size) => { const n = el('span', { class: 'dibujo', 'aria-hidden': 'true' }); n.innerHTML = window.SMIconos ? window.SMIconos.svg(name, size) : ''; return n; };

  function buildAssistant() {
    app = q('#assistantApp'); if (!app) return;
    app.addEventListener('click', e => { if (e.target.closest('button')) userStep = true; }, true);
    const chips = q('#guiaSintomas'), AS = window.SolucarAsistente;
    if (chips && AS) chips.replaceChildren(...SYMPTOMS.map(text => el('button', { type: 'button', text, onclick: () => {
      const r = AS.interpret(text), system = SYSTEMS.find(x => x.id === r.systems[0]?.id);
      Object.assign(state, EMPTY, { free: text, system: system || null }); userStep = true; SM.track('assistant_symptom', { system: system?.id || 'otro' });
      step(system ? 3 : 1); if (matchMedia('(max-width:999px)').matches) app.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
    } })));
    render();
  }
  function head(n, title) {
    return el('div', { class: 'sm2-as-head' }, el('span', { text: 'Paso ' + n + ' de 3' }), el('h3', { text: title, tabindex: '-1' }), el('div', { class: 'sm2-as-bar', style: '--p:' + (n / 3).toFixed(3), 'aria-hidden': 'true' }, el('i')));
  }
  function vehicleLine() {
    const v = SM.vehicle.get();
    return el('p', { class: 'sm2-as-vehiculo' }, v ? SM.plateTag(v) : null, el('span', { text: v ? (v.brand || v.model ? SM.vehicle.label(v) : 'Patente guardada') : 'Sin vehículo indicado (opcional)' }), el('button', { type: 'button', class: 'enlace', text: v ? 'Cambiar' : 'Agregar mi patente', onclick: () => SM.openVehicle() }));
  }
  function freeResult(AS, res) {
    res.replaceChildren(); if (!state.free) return;
    const r = AS.interpret(state.free);
    if (r.code) {
      state.code = state.code || r.code;
      res.append(el('p', { text: 'Detectamos un código de pieza: ' + r.code + '. Lo incluiremos en tu solicitud.' }), el('a', { class: 'button button-outline', href: 'tienda.html?q=' + encodeURIComponent(r.code), text: 'Buscar el código ' + r.code + ' en la tienda' }));
    }
    if (r.parts.length && !state.name) state.name = r.parts.sort((a, b) => b.length - a.length)[0];
    const sys = r.systems.map(x => SYSTEMS.find(y => y.id === x.id)).filter(Boolean);
    if (sys.length) {
      res.append(el('p', { text: (r.confident ? 'Esto parece relacionado con' : 'Podría estar relacionado con') + ' (orientación, no es un diagnóstico):' }),
        el('div', { class: 'sm2-actions' }, ...sys.map((x, i) => button(x.label, i === 0 && r.confident, () => { state.system = x; SM.track('assistant_system', { system: x.id, via: 'texto' }); step(2); }))));
    } else if (!r.code) res.append(el('p', { text: 'No pudimos asociarlo a un sistema. Elige uno abajo o continúa con «Otro o no estoy seguro»: nuestro equipo lo revisa.' }));
    if (r.safety) res.append(el('p', { class: 'sm2-safety', role: 'note', text: 'Si notas fallas en frenos, dirección, temperatura o humo, evita conducir y solicita una revisión mecánica profesional.' }));
    SM.track('assistant_free_text', { systems: r.systems.length, code: !!r.code }); // nunca se envía el texto
  }
  function render() {
    if (!app) return;
    const AS = window.SolucarAsistente, v = SM.vehicle.get(), s = state.system || SYSTEMS.at(-1);
    app.replaceChildren();
    if (state.step === 1) {
      app.append(head(1, '¿Qué necesita tu vehículo?'), vehicleLine());
      if (AS) {
        const ta = el('textarea', { id: 'asFree', rows: 2, maxlength: 300, placeholder: 'Ej.: ruido al frenar, cambio de aceite, código 04465-0D090' }), res = el('div', { class: 'sm3-as-result', 'aria-live': 'polite' });
        ta.value = state.free; const show = () => { state.free = ta.value.trim(); freeResult(AS, res); };
        ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); show(); } });
        app.append(el('label', { class: 'sm2-field', for: 'asFree' }, el('span', { text: 'Descríbelo con tus palabras' })), el('div', { class: 'sm3-as-free-row' }, ta, button('Orientarme', false, show)), res);
        if (state.free) show();
      }
      app.append(el('p', { class: 'sm2-as-o', text: 'O elige la parte del vehículo' }), el('div', { class: 'sm2-as-options', role: 'group', 'aria-label': 'Sistemas del vehículo' }, ...SYSTEMS.map(x =>
        el('button', { type: 'button', class: 'sm2-as-option', 'aria-pressed': String(state.system?.id === x.id), onclick: () => { state.system = x; SM.track('assistant_system', { system: x.id }); step(2); } }, drawing(x.icon || x.label, 36), el('strong', { text: x.label }), el('small', { text: x.hint })))));
    } else if (state.step === 2) {
      const field = (id, label, placeholder, key) => { const i = el('input', { id, placeholder, maxlength: 120, value: state[key] }); i.addEventListener('input', () => { state[key] = i.value; }); return el('label', { class: 'sm2-field', for: id }, el('span', { text: label }), i); };
      const radio = (val, text) => { const i = el('input', { type: 'radio', name: 'asPhoto', value: val, checked: state.photo === val }); i.addEventListener('change', () => { state.photo = val; }); return el('label', {}, i, ' ' + text); };
      app.append(head(2, '¿Conoces el nombre o código del repuesto?'), el('p', { class: 'sm2-help', text: 'Si no lo sabes, continúa: te mostramos las opciones igual.' }),
        el('div', { class: 'sm2-grid2' }, field('asName', 'Nombre del repuesto', 'Ej.: pastillas delanteras', 'name'), field('asCode', 'Código o número de pieza', 'Ej.: OEM 04465-0D090', 'code')),
        el('fieldset', { class: 'sm2-as-photo' }, el('legend', { text: '¿Tienes una fotografía de la pieza?' }), radio('si', 'Sí, puedo enviarla por WhatsApp'), radio('no', 'No por ahora')),
        el('div', { class: 'sm2-actions' }, button('Ver resultado', true, () => step(3)), button('Atrás', false, () => step(1))));
    } else {
      const cats = s.cat ? categoryNames.filter(c => s.cat.test(c)) : [];
      const summary = [v ? 'Vehículo: ' + SM.vehicle.label(v, true) : '', 'Sistema: ' + s.label, state.free ? 'Descripción: ' + state.free.replace(/[.\s]+$/, '') : '', state.name ? 'Repuesto: ' + state.name : '', state.code ? 'Código: ' + state.code : '', state.photo === 'si' ? 'Tengo una foto de la pieza.' : ''].filter(Boolean).join('. ');
      app.append(head(3, 'Esto es lo que te recomendamos'));
      if (s.safety) app.append(el('p', { class: 'sm2-safety', role: 'note', text: 'Frenos, dirección y suspensión afectan tu seguridad. Si notas ruidos, vibraciones o pérdida de eficacia, evita conducir y solicita una revisión mecánica profesional. No podemos diagnosticar fallas a distancia.' }));
      if (cats.length) app.append(el('p', { text: 'Mira estos productos del catálogo:' }), el('div', { class: 'guia-categorias' }, ...cats.map(c => el('a', { href: 'tienda.html?categoria=' + encodeURIComponent(c) + (state.name ? '&q=' + encodeURIComponent(state.name) : '') }, drawing(c, 36), el('span', { text: c })))));
      else app.append(el('p', { text: 'No tenemos una categoría publicada para esto. Nuestro equipo puede buscar la pieza por ti.' }));
      app.append(el('p', { class: 'sm2-as-o', text: 'O pídelo directamente. Enviaremos este resumen:' }), el('p', { class: 'sm2-as-summary', text: summary + '.' }),
        el('div', { class: 'sm2-actions' }, button('Pasar a cotización', true, () => {
          const d = q('#quoteDescription'), p = q('#quotePlate'); if (d) d.value = ('Solicitud desde el asistente. ' + summary + '.').slice(0, 2000);
          if (v?.plate && p && !p.value) { p.value = v.plate; p.dispatchEvent(new Event('input', { bubbles: true })); }
          SM.track('assistant_to_quote', { system: s.id }); go('#cotizar', '#quotePlate');
        }), el('a', { class: 'button button-outline', target: '_blank', rel: 'noopener noreferrer', 'data-wa-source': 'asistente', href: SM.wa.url('Hola Solucar Más. Necesito ayuda para encontrar un repuesto. ' + summary + '.'), text: 'Enviar por WhatsApp' })),
        el('div', { class: 'sm2-as-pie' }, el('button', { type: 'button', class: 'enlace', text: 'Agregar nombre o código', onclick: () => step(2) }), el('button', { type: 'button', class: 'enlace', text: 'Empezar de nuevo', onclick: () => { Object.assign(state, EMPTY); render(); } })));
    }
    if (userStep) app.querySelector('h3')?.focus({ preventScroll: true }); userStep = false;
  }
  document.addEventListener('sm:vehicle', () => { // no se pierde lo que el cliente ya escribió
    const line = app?.querySelector('.sm2-as-vehiculo'); if (line) line.replaceWith(vehicleLine()); else if (app && state.step === 3) render();
  });

  // Mantener un borrador independiente por motivo mientras la página esté abierta.
  function directContact() {
    const field = q('#waDraft'), link = q('#waDirect');
    const topics = document.querySelectorAll('.direct-topics button');
    const drafts = {
      general: field.defaultValue,
      pedido: '¡Hola, Solucar Más! Quisiera consultar el estado de mi pedido.',
      flota: '¡Hola, Solucar Más! Quiero cotizar repuestos para mi taller o flota. ¿Les puedo enviar mi lista?'
    };
    let topic = 'general';
    function update() {
      drafts[topic] = field.value;
      link.href = SM.wa.url(field.value.trim() || '¡Hola, Solucar Más!');
    }
    function select(next) {
      topic = next;
      field.value = drafts[next];
      topics.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.topic === next)));
      update();
    }
    topics.forEach(b => b.addEventListener('click', () => select(b.dataset.topic)));
    field.addEventListener('input', update);
    function route() {
      if (location.hash === '#soluciones') select('flota');
      if (location.hash === '#contacto') select('general');
    }
    update();
    route();
    addEventListener('hashchange', route);
    document.querySelectorAll('a[href$="#soluciones"],a[href$="#contacto"]').forEach(a =>
      a.addEventListener('click', () => { if (a.hash === location.hash) route(); }));
  }

  function init() {
    directContact(); heroPlate(); heroParts(); heroGear(); buildAssistant();
    if (typeof loadCategories === 'function') loadCategories().then(() => { if (state.step === 3) render(); }).catch(() => {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
