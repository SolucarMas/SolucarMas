/* SOLUCAR MÁS · Asistente de repuestos por reglas (V3.0 fase 5)
   ---------------------------------------------------------------
   Interpreta lo que el cliente escribe con reglas fijas y transparentes. NO es inteligencia artificial,
   NO diagnostica fallas y NO inventa compatibilidades, precios ni equivalencias: solo orienta hacia
   un sistema del vehículo, una búsqueda en la tienda o una cotización con el equipo.
   No envía nada a servicios externos. Funciona en el navegador y en Node (pruebas). */
(function (root) {
  'use strict';
  const deaccent = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const norm = s => deaccent(s).toLowerCase().replace(/[^a-z0-9ñ\s-]/g, ' ').replace(/\s+/g, ' ').trim();

  // Sistema → palabras de PIEZAS que lo identifican (nombres comunes, sin afirmar compatibilidades).
  const PARTS = {
    frenos: ['pastilla', 'pastillas', 'balata', 'balatas', 'disco', 'discos', 'freno', 'frenos', 'liquido de freno', 'caliper', 'calibrador', 'tambor', 'zapata', 'zapatas'],
    mantencion: ['aceite', 'filtro', 'filtros', 'refrigerante', 'anticongelante', 'lubricante', 'mantencion', 'cambio de aceite', 'filtro de aire', 'filtro de aceite', 'filtro de combustible', 'filtro de polen', 'filtro de cabina'],
    luces: ['ampolleta', 'ampolletas', 'foco', 'focos', 'optico', 'opticos', 'faro', 'farol', 'luz', 'luces', 'neblinero', 'intermitente'],
    motor: ['correa', 'correas', 'bujia', 'bujias', 'empaquetadura', 'distribucion', 'bobina', 'inyector', 'termostato', 'bomba de agua', 'radiador'],
    suspension: ['amortiguador', 'amortiguadores', 'rotula', 'rotulas', 'terminal', 'terminales', 'bandeja', 'bieleta', 'espiral', 'resorte', 'cremallera', 'direccion', 'suspension'],
    electrico: ['bateria', 'baterias', 'alternador', 'motor de arranque', 'sensor', 'sensores', 'fusible', 'relay', 'rele'],
    transmision: ['embrague', 'clutch', 'disco de embrague', 'prensa', 'rodamiento', 'collarin', 'caja de cambios', 'homocinetica', 'palier']
  };
  // Sistema → SÍNTOMAS que el cliente suele describir. Solo sugieren qué sistema conversar; no son un diagnóstico.
  const SYMPTOMS = {
    frenos: ['ruido al frenar', 'chirrido al frenar', 'chilla al frenar', 'frena mal', 'pedal blando', 'pedal duro', 'vibra al frenar', 'tiembla al frenar', 'luz de freno'],
    mantencion: ['toca mantencion', 'kilometraje', 'cambio de aceite', 'luz de aceite', 'se calienta', 'recalienta', 'temperatura alta', 'pierde agua', 'pierde refrigerante'],
    luces: ['no prende la luz', 'se quemo', 'luz quemada', 'no enciende el foco', 'alumbra poco'],
    motor: ['tironea', 'falla el motor', 'pierde fuerza', 'ralenti inestable', 'chequeo motor', 'check engine', 'ruido en el motor', 'humo'],
    suspension: ['golpe en la suspension', 'ruido al pasar lomos', 'ruido en los baches', 'se va hacia un lado', 'tira hacia un lado', 'volante vibra', 'rebota', 'direccion dura'],
    electrico: ['no parte', 'no arranca', 'bateria descargada', 'se descarga', 'luz de bateria', 'no da contacto'],
    transmision: ['patina el embrague', 'no entran los cambios', 'cuesta pasar los cambios', 'ruido al pasar cambios', 'pedal de embrague duro']
  };
  // Palabras que siempre muestran la advertencia de seguridad (frenos, dirección, humo, temperatura…).
  const SAFETY = ['freno', 'frenos', 'frena', 'pedal', 'direccion', 'volante', 'humo', 'olor a quemado', 'recalienta', 'se calienta', 'temperatura', 'luz de aceite', 'suspension', 'rotula', 'amortiguador'];

  const hasPhrase = (text, phrase) => (' ' + text + ' ').includes(' ' + phrase + ' ');
  // Código de pieza: 5+ caracteres con dígitos (y quizás letras/guiones), p. ej. 04465-0D090, 90915-YZZD2, W712/75.
  const CODE_RE = /(?:^|\s)([a-z0-9]*\d[a-z0-9]*(?:[-/.][a-z0-9]+)+|[a-z]{0,4}\d{4,}[a-z0-9]*|\d+[a-z]+\d+[a-z0-9]*)(?=\s|$)/i;

  /**
   * @param {string} raw texto libre del cliente
   * @returns {{text:string, code:string|null, parts:string[], systems:{id:string,score:number,why:string[]}[], safety:boolean, confident:boolean}}
   */
  function interpret(raw) {
    const original = String(raw || '').slice(0, 300);
    const text = norm(original);
    const out = { text: original.trim(), code: null, parts: [], systems: [], safety: false, confident: false };
    if (!text) return out;
    const codeMatch = original.replace(/[^\w\s\-/.]/g, ' ').match(CODE_RE);
    if (codeMatch && !/^\d{4}$/.test(codeMatch[1])) out.code = codeMatch[1].toUpperCase();
    const score = {};
    const add = (id, pts, why) => { (score[id] = score[id] || { id, score: 0, why: [] }); score[id].score += pts; if (!score[id].why.includes(why)) score[id].why.push(why); };
    for (const [id, words] of Object.entries(SYMPTOMS)) for (const w of words) if (hasPhrase(text, w)) add(id, 3, w);
    for (const [id, words] of Object.entries(PARTS)) for (const w of words) if (hasPhrase(text, w)) { add(id, 2, w); if (!out.parts.includes(w)) out.parts.push(w); }
    // Palabras con errores de tipeo: se corrigen con el mismo vocabulario del buscador (si está cargado).
    const SM = root.SM;
    if (SM && typeof SM.searchCandidates === 'function' && !out.parts.length) {
      for (const c of SM.searchCandidates(original).slice(1)) {
        const n = norm(c);
        for (const [id, words] of Object.entries(PARTS)) if (words.includes(n)) { add(id, 1, n); if (!out.parts.includes(n)) out.parts.push(n); }
      }
    }
    out.systems = Object.values(score).sort((a, b) => b.score - a.score).slice(0, 3);
    out.safety = SAFETY.some(w => hasPhrase(text, w)) || out.systems.some(s => s.id === 'frenos' || s.id === 'suspension');
    // «Seguro» solo si un sistema gana con claridad; si hay empate, el cliente elige.
    out.confident = out.systems.length === 1 || (out.systems.length > 1 && out.systems[0].score > out.systems[1].score);
    return out;
  }

  const api = { interpret, _norm: norm };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SolucarAsistente = api;
})(typeof window !== 'undefined' ? window : globalThis);
