// Despacho manual. No se transfieren datos del pedido al abrir el portal.
window.SolucarBlue = (() => {
  const portal = 'https://app.bluex.cl/';
  const tracking = 'https://www.blue.cl/enviar/seguimiento';
  const parse = value => /^Blue Express: ([0-9]{1,30})$/.exec(value || '')?.[1] || '';
  function link(label, url) {
    const a = document.createElement('a');
    a.href = url;
    a.textContent = label;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }
  function selected(order) {
    return order.customer?.metodo_envio === 'blue_por_pagar' || Boolean(parse(order.tracking));
  }
  function method(order) {
    if(selected(order)) return 'Blue Express · Envío por pagar a domicilio';
    return order.customer?.metodo_envio === 'propio' ? 'Reparto de Solucar Más' : 'Por confirmar';
  }
  function editor(input, order = {}) {
    const container = document.createElement('div');
    container.style.cssText = 'display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:12px 0';
    const label = document.createElement('label');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.style.cssText = 'width:auto;min-height:0;margin-right:8px';
    label.append(check, 'Enviar por Blue Express');
    const previous = input.value;
    let other = parse(previous) ? '' : previous;
    let number = parse(previous);
    const hint = input.placeholder;
    const aria = input.getAttribute('aria-label');
    const requested = selected(order) && !previous;
    check.checked = requested || Boolean(number);
    function display() {
      input.value = check.checked ? number : other;
      input.placeholder = check.checked ? 'Número de envío Blue Express' : hint;
      input.inputMode = check.checked ? 'numeric' : 'text';
      input.maxLength = check.checked ? 30 : 200;
      if (check.checked) {
        input.setAttribute('aria-label', 'Número de envío Blue Express');
        input.pattern = '[0-9]{1,30}';
        // Admitir la preparación del pedido antes de generar la etiqueta.
        input.required = !requested;
      } else {
        input.removeAttribute('pattern');
        input.required = false;
        if (aria) input.setAttribute('aria-label', aria);
        else input.removeAttribute('aria-label');
      }
    }
    check.addEventListener('change', () => {
      if (check.checked) other = input.value;
      else number = input.value;
      display();
      input.focus();
    });
    display();
    const help = document.createElement('small');
    help.textContent = 'Crea la etiqueta en Blue Express y copia el número de envío aquí. Cambia a Despachado cuando entregues el paquete al transportista.';
    container.append(label, link('Crear etiqueta en Blue Express ↗', portal), help);
    return { container, value() {
      if (!check.checked) return input.value;
      if (!input.reportValidity()) return null;
      return input.value ? 'Blue Express: ' + input.value : '';
    }};
  }
  function show(parent, reference) {
    const os = parse(reference);
    if (!os) return false;
    const box = document.createElement('div');
    box.style.cssText = 'display:grid;gap:6px;margin:12px 0;overflow-wrap:anywhere';
    const code = document.createElement('strong');
    code.style.userSelect = 'all';
    code.textContent = os;
    box.append('Número de envío Blue Express', code, link('Consultar en Blue Express ↗', tracking));
    parent.append(box);
    return true;
  }
  return { editor, show, parse, selected, method };
})();
