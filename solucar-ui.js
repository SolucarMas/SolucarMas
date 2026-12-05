/* SOLUCAR MÁS · Accesibilidad y campos de perfil, sin reemplazar la autenticación existente. */
(() => {
  'use strict';
  const countries = [ ['CL','🇨🇱','+56'],['AR','🇦🇷','+54'],['BO','🇧🇴','+591'],['BR','🇧🇷','+55'],['CO','🇨🇴','+57'],['EC','🇪🇨','+593'],['PY','🇵🇾','+595'],['PE','🇵🇪','+51'],['UY','🇺🇾','+598'],['VE','🇻🇪','+58'],['US','🇺🇸','+1'],['ES','🇪🇸','+34'] ];
  function addVisibilityButtons(){
    for(const input of document.querySelectorAll('input[type="password"]')){
      if(input.closest('.sm-password-wrap'))continue;
      const wrap=document.createElement('div');wrap.className='sm-password-wrap';
      input.parentNode.insertBefore(wrap,input);wrap.appendChild(input);
      const btn=document.createElement('button');btn.type='button';btn.className='sm-password-toggle';
      btn.textContent='Mostrar';btn.setAttribute('aria-label','Mostrar contraseña');btn.setAttribute('aria-pressed','false');
      btn.addEventListener('click',()=>{
        const show=input.type==='password';input.type=show?'text':'password';
        btn.textContent=show?'Ocultar':'Mostrar';btn.setAttribute('aria-pressed',String(show));
        btn.setAttribute('aria-label',show?'Ocultar contraseña':'Mostrar contraseña');
      });wrap.appendChild(btn);
    }
  }
  function enhanceProfilePhone(){
    const input=document.querySelector('#profilePhone'); if(!input || document.querySelector('#profilePhoneCountry'))return;
    const container=document.createElement('div');container.className='sm-phone-field';
    const select=document.createElement('select');select.id='profilePhoneCountry';select.setAttribute('aria-label','Código de país');
    for(const [code,flag,prefix] of countries){const op=document.createElement('option');op.value=prefix;op.textContent=flag+' '+prefix;op.dataset.country=code;select.appendChild(op);}
    input.parentNode.insertBefore(container,input);container.append(select,input);
    input.placeholder='9 1234 5678';input.autocomplete='tel-national';
    const hint=document.createElement('small');hint.className='sm-field-hint';hint.textContent='Selecciona el prefijo y escribe tu número. Se guardará completo con código internacional.';container.after(hint);
    // Cuando se carga un teléfono guardado, seleccionar prefijo sin alterar el dato almacenado.
    let touched=false;
    const matchPrefix=()=>{
      if(touched)return;
      const value=(input.value||'').trim();
      const match=[...countries].sort((a,b)=>b[2].length-a[2].length).find(c=>value.startsWith(c[2]));
      if(match)select.value=match[2];
    };
    input.addEventListener('focus',matchPrefix);select.addEventListener('change',()=>{touched=true;});
    const form=input.closest('form');
    if(form)form.addEventListener('submit',()=>{
      let raw=(input.value||'').trim();if(!raw)return;
      // El formulario original utiliza input.value; lo convertimos ANTES de su manejador de submit.
      const prefix=select.value;
      if(!raw.startsWith('+')){
        raw=raw.replace(/[^\d]/g,''); if(raw.startsWith('0'))raw=raw.replace(/^0+/,'');
        input.value=prefix+' '+raw;
      }else if(raw.startsWith(prefix)){
        // Mantener lo ingresado explícitamente sin duplicar el prefijo.
        input.value=raw;
      }
    },true);
  }
  function addTownSuggestions(){
    const input=document.querySelector('#profileTown');if(!input || input.hasAttribute('list'))return;
    const dl=document.createElement('datalist');dl.id='smComunas';
    const towns=['Alhué','Buin','Calera de Tango','Cerrillos','Cerro Navia','Colina','Conchalí','El Bosque','Estación Central','Huechuraba','Independencia','Isla de Maipo','La Cisterna','La Florida','La Granja','La Pintana','La Reina','Lampa','Las Condes','Lo Barnechea','Lo Espejo','Lo Prado','Macul','Maipú','Melipilla','Ñuñoa','Padre Hurtado','Paine','Pedro Aguirre Cerda','Peñalolén','Pirque','Providencia','Pudahuel','Puente Alto','Quilicura','Quinta Normal','Recoleta','Renca','San Bernardo','San Joaquín','San José de Maipo','San Miguel','San Ramón','Santiago','Talagante','Vitacura','Valparaíso','Viña del Mar','Concepción','Antofagasta','Temuco','Rancagua','La Serena','Coquimbo','Arica','Iquique','Puerto Montt','Valdivia'];
    for(const town of towns){const o=document.createElement('option');o.value=town;dl.append(o)}
    input.setAttribute('list',dl.id);input.parentNode.append(dl);
  }
  function enhanceHomeNavigation() {
    const header = document.querySelector('body[data-page="home"] .site-header');
    const nav = header?.querySelector('#mainNav');
    const toggle = header?.querySelector('#menuToggle');
    if (!nav || !toggle) return;

    const mobile = window.matchMedia('(max-width: 850px)');
    const links = [...nav.querySelectorAll('a[href]')];
    const close = (returnFocus = false) => {
      nav.classList.remove('open');
      nav.inert = mobile.matches;
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Abrir menú');
      if (returnFocus) toggle.focus({ preventScroll: true });
    };
    const isOpen = () => mobile.matches && nav.classList.contains('open');
    const path = url => url.pathname.replace(/\/index\.html$/, '/');
    const markCurrentLink = () => {
      const current = new URL(window.location.href);
      const currentPath = path(current);
      const local = links.filter(link => path(new URL(link.href)) === currentPath);
      const active = local.find(link => new URL(link.href).hash === current.hash)
        || local.find(link => !new URL(link.href).hash);
      for (const link of links) {
        link.classList.toggle('active', link === active);
        if (link === active) link.setAttribute('aria-current', new URL(link.href).hash ? 'location' : 'page');
        else link.removeAttribute('aria-current');
      }
    };

    nav.addEventListener('click', event => {
      if (mobile.matches && event.target.closest('a[href]')) close();
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !isOpen()) return;
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }, true);
    document.addEventListener('click', event => {
      // app.js toggles the button at the target before this document handler runs.
      if (toggle.contains(event.target)) {
        const open = isOpen();
        nav.inert = mobile.matches && !open;
        toggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
        if (open) links[0]?.focus({ preventScroll: true });
      } else if (isOpen() && !nav.contains(event.target)) {
        close(nav.contains(document.activeElement));
      }
    });
    document.addEventListener('focusin', event => {
      if (isOpen() && !nav.contains(event.target) && !toggle.contains(event.target)) close();
    });
    mobile.addEventListener('change', () => close());
    window.addEventListener('hashchange', markCurrentLink);
    close();
    markCurrentLink();
  }
  function init(){addVisibilityButtons();enhanceProfilePhone();addTownSuggestions();enhanceHomeNavigation()}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
