/* SOLUCAR MÁS · Checkout v2: validaciones chilenas, conservación de datos ante errores,
   indicador de pasos y revisión final. No modifica el flujo de pago (pago.js) ni el servidor. */
'use strict';
(() => {
  const $ = s => document.querySelector(s);
  const form = $('#paymentForm'); if (!form) return;
  const KEY = 'solucar-checkout-borrador-v1';
  const FIELDS = ['orderName', 'orderEmail', 'orderPhoneCountry', 'orderPhone', 'orderTown', 'orderNotes', 'orderRegion', 'orderStreet', 'orderNumber', 'orderUnit', 'orderRecipient'];

  /* Conservar lo escrito si la página se recarga o el pago falla (solo en esta pestaña). */
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) || '{}');
    for (const id of FIELDS) {
      const n = document.getElementById(id); const v = saved[id]; if (!n || typeof v !== 'string') continue;
      // Los <select> (prefijo telefónico, región) traen un valor por defecto: se restauran si el valor guardado es una opción válida.
      if (n.tagName === 'SELECT') { if ([...n.options].some(o => o.value === v)) { n.value = v; n.dispatchEvent(new Event('change', { bubbles: true })); } }
      else if (!n.value) n.value = v.slice(0, 300);
    }
  } catch { /* sin almacenamiento */ }
  const persist = () => { try { const d = {}; for (const id of FIELDS) { const n = document.getElementById(id); if (n) d[id] = n.value; } sessionStorage.setItem(KEY, JSON.stringify(d)); } catch {} };

  /* Validaciones con mensajes comprensibles (reportValidity de pago.js las respeta). */
  const msg = (input, text) => {
    input.setCustomValidity(text || '');
    const box = input.closest('.field') || input.parentElement; let hint = box.querySelector('.sm2-field-error');
    if (text && input.dataset.touched) { if (!hint) { hint = document.createElement('small'); hint.className = 'sm2-field-error'; hint.id = input.id + 'Err'; box.append(hint); input.setAttribute('aria-describedby', hint.id); } hint.textContent = text; input.setAttribute('aria-invalid', 'true'); }
    else { hint?.remove(); input.removeAttribute('aria-invalid'); }
  };
  const rules = {
    orderEmail: v => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v.trim()) ? '' : 'Escribe un correo válido, por ejemplo nombre@correo.cl.',
    orderPhone: v => {
      const country = $('#orderPhoneCountry')?.value || '+56';
      let d = v.replace(/\D/g, ''); if (country === '+56') { if (d.startsWith('56') && d.length === 11) d = d.slice(2); if (d.startsWith('0')) d = d.slice(1); return /^[2-9]\d{8}$/.test(d) ? '' : 'Número chileno de 9 dígitos, por ejemplo 9 1234 5678.'; }
      return d.length >= 7 && d.length <= 13 ? '' : 'Revisa el número de teléfono.';
    },
    orderName: v => v.trim().length >= 4 && /\s/.test(v.trim()) ? '' : 'Escribe tu nombre y apellido.',
    orderRecipient: v => v.trim().length >= 3 ? '' : 'Indica quién recibirá el pedido.',
    orderNumber: v => /\d/.test(v) || /^s\/?n$/i.test(v.trim()) ? '' : 'Indica el número de la dirección (o «S/N»).',
    orderTown: v => v.trim().length >= 3 ? '' : 'Indica tu comuna.'
  };
  for (const [id, rule] of Object.entries(rules)) {
    const n = document.getElementById(id); if (!n) continue;
    const check = () => msg(n, n.value ? rule(n.value) : '');
    n.addEventListener('blur', () => { n.dataset.touched = '1'; check(); });
    n.addEventListener('input', check);
    check();
  }
  $('#orderPhoneCountry')?.addEventListener('change', () => $('#orderPhone')?.dispatchEvent(new Event('input')));
  form.addEventListener('submit', () => { for (const id of Object.keys(rules)) { const n = document.getElementById(id); if (n) { n.dataset.touched = '1'; n.dispatchEvent(new Event('input')); } } }, true);

  /* Indicador de pasos: avanza a medida que se completan las secciones. */
  const steps = [...document.querySelectorAll('#checkoutSteps li')];
  const filled = ids => ids.every(id => { const n = document.getElementById(id); return n && n.value.trim() && n.checkValidity(); });
  function paint() {
    const s1 = filled(['orderName', 'orderEmail', 'orderPhone', 'orderTown']);
    const s2 = s1 && filled(['orderRegion', 'orderStreet', 'orderNumber', 'orderRecipient']);
    const s3 = s2 && $('#purchaseConsent')?.checked;
    const current = !s1 ? 1 : !s2 ? 2 : !s3 ? 3 : 4;
    steps.forEach((li, i) => { li.classList.toggle('done', i < current); li.classList.toggle('current', i === current); if (i === current) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    review();
  }
  function review() {
    const list = $('#reviewList'); if (!list) return;
    const v = id => document.getElementById(id)?.value.trim() || '';
    const address = [v('orderStreet') && v('orderStreet') + ' ' + v('orderNumber'), v('orderUnit'), v('orderTown'), v('orderRegion')].filter(Boolean).join(', ');
    const rows = [['Comprador', v('orderName')], ['Correo', v('orderEmail')], ['Teléfono', v('orderPhone') && ($('#orderPhoneCountry')?.value || '') + ' ' + v('orderPhone')], ['Despacho', $('#shippingSummary').textContent], ['Entrega en', address], ['Recibe', v('orderRecipient')], ['Total productos', $('#finalTotal')?.textContent || '']];
    list.replaceChildren(...rows.flatMap(([k, val]) => { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = val || 'Pendiente'; if (!val) dd.className = 'sm2-missing'; return [dt, dd]; }));
  }
  form.addEventListener('input', () => { persist(); paint(); });
  form.addEventListener('change', () => { persist(); paint(); });
  new MutationObserver(review).observe($('#finalTotal') || document.body, { childList: true, characterData: true, subtree: true });

  paint();
})();
