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
    return ['blue','blue_por_pagar'].includes(order.customer?.metodo_envio) || Boolean(parse(order.tracking));
  }
  function method(order) {
    const c=order.customer||{};
    if(c.metodo_envio==='retiro') return 'Retiro en tienda · Sin costo';
    if(c.metodo_envio==='solucar_rm') return 'Solucar Más · RM · Entrega '+(c.delivery_window||'por confirmar')+' · $3.990 incluidos';
    if(c.metodo_envio==='blue') return 'Blue Express · '+(c.paquetes_blue?.length>1?'':'Talla ')+c.talla_blue+' · $'+Number(c.envio_clp).toLocaleString('es-CL')+' incluidos';
    if(selected(order)) return 'Blue Express · Envío por pagar a domicilio';
    return order.customer?.metodo_envio === 'propio' ? 'Reparto de Solucar Más' : 'Por confirmar';
  }
  function copyButton(label, text) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary';
    button.style.cssText = 'font:inherit;font-size:.85rem;font-weight:650;padding:6px 10px;min-height:34px;width:auto;justify-self:start;border-radius:8px;cursor:pointer';
    button.textContent = 'Copiar';
    button.setAttribute('aria-label', 'Copiar ' + label);
    button.setAttribute('aria-live', 'polite');
    let timer;
    button.addEventListener('click', async () => {
      clearTimeout(timer);
      try {
        await navigator.clipboard.writeText(text.textContent);
        button.textContent = 'Copiado';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(text);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        button.textContent = 'Copia el texto seleccionado';
      }
      timer = setTimeout(() => { button.textContent = 'Copiar'; }, 2500);
    });
    return button;
  }
  function shipment(order) {
    const c = order.customer || {};
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Datos para el envío individual';
    summary.style.cssText = 'font-weight:700;cursor:pointer';
    const list = document.createElement('div');
    list.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr));gap:12px;margin:12px 0';
    for (const [name, value] of [
      ['Pedido', order.buy_order], ['Destinatario', c.receptor || c.nombre],
      ['Teléfono de contacto', c.telefono], ['Correo de contacto', c.correo],
      ['Región', c.region], ['Comuna', c.comuna], ['Calle', c.calle],
      ['Número', c.numero], ['Casa o depto.', c.unidad], ['Indicaciones', c.notas]
    ]) {
      if (!value) continue;
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;gap:4px;align-content:start;overflow-wrap:anywhere;min-width:0';
      const title = document.createElement('small');
      title.textContent = name;
      const text = document.createElement('span');
      text.textContent = value;
      text.style.userSelect = 'all';
      row.append(title, text, copyButton(name, text));
      list.append(row);
    }
    if(Array.isArray(c.paquetes_blue)){
      c.paquetes_blue.forEach((box,i)=>{
        const row=document.createElement('p');
        const contents=box.items.map(item=>item.qty+' × '+(order.items?.find(x=>x.id===item.id)?.nombre||item.id)).join(', ');
        row.textContent='Paquete '+(i+1)+' · Talla '+box.size+' · '+(box.grams/1000).toLocaleString('es-CL')+' kg · $'+box.fee.toLocaleString('es-CL')+' — '+contents;
        list.append(row);
      });
    }
    details.append(summary, list);
    return details;
  }
  function editor(input, order = {}) {
    const container = document.createElement('div');
    container.style.cssText = 'display:grid;gap:10px;margin:14px 0;min-width:0';
    if(['retiro','solucar_rm'].includes(order.customer?.metodo_envio)){
      container.hidden=true;
      if(order.customer.metodo_envio==='retiro')input.hidden=true;
      return {container,value:()=>input.value};
    }
    const label = document.createElement('label');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.style.cssText = 'width:auto;min-height:0;margin-right:8px';
    label.append(check, 'Enviar por Blue Express');
    const panel = document.createElement('div');
    panel.style.cssText = 'border:1px solid var(--line,#8192a6);border-radius:12px;padding:14px;overflow-wrap:anywhere';
    const previous = input.value;
    const saved = parse(previous);
    const requested = ['blue','blue_por_pagar'].includes(order.customer?.metodo_envio);
    let other = saved ? '' : previous;
    let number = saved;
    const hint = input.placeholder;
    const aria = input.getAttribute('aria-label');
    check.checked = requested || Boolean(saved);
    if (!requested) container.append(label);
    const title = document.createElement('strong');
    title.textContent = saved ? 'Orden de Servicio (OS) · ' + saved : 'Orden de Servicio (OS) pendiente';
    const help = document.createElement('p');
    help.textContent = saved
      ? 'El cliente ya puede consultar este número en su enlace de seguimiento.'
      : order.customer?.metodo_envio==='blue'
        ? 'El cliente ya pagó el envío. En Blue Express elige Nuevo Envío a domicilio con pago del remitente. Pega la OS y guarda el estado.'
      : 'En Blue Express elige Nuevo Envío, registra este pedido a domicilio por pagar y pega aquí el número de la etiqueta. Guarda el estado para compartirlo con el cliente.';
    panel.append(title, help, shipment(order));
    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:12px;flex-wrap:wrap;margin-top:10px;align-items:center';
    actions.append(link('Abrir Blue Express ↗', portal));
    if (saved) actions.append(link('Consultar seguimiento ↗', tracking));
    panel.append(actions);
    container.append(panel);
    function display() {
      panel.hidden = !check.checked;
      input.value = check.checked ? number : other;
      input.placeholder = check.checked ? 'Número de OS de Blue Express' : hint;
      input.inputMode = check.checked ? 'numeric' : 'text';
      input.maxLength = check.checked ? 30 : 200;
      input.required = check.checked && (!requested || !!saved);
      if (check.checked) {
        input.setAttribute('aria-label', 'Orden de Servicio de Blue Express');
        input.pattern = '[0-9]{1,30}';
      } else {
        input.removeAttribute('pattern');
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
    return { container, value(stage) {
      if (!check.checked) return input.value;
      if (!input.value && ['Despachado','Entregado','Entrega no concretada'].includes(stage)) {
        input.setCustomValidity('Ingresa la Orden de Servicio antes de marcar el pedido como despachado.');
        input.reportValidity();
        input.setCustomValidity('');
        return null;
      }
      if (!input.reportValidity()) return null;
      return input.value ? 'Blue Express: ' + input.value : other;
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
    box.append('Blue Express · Orden de Servicio (OS)', code,
      copyButton('número de seguimiento', code), link('Consultar en Blue Express ↗', tracking));
    parent.append(box);
    return true;
  }
  return { editor, show, parse, selected, method };
})();
