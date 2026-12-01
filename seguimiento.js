'use strict';
(()=>{
 const $=id=>document.getElementById(id), conf=window.SOLUCAR_AUTH_CONFIG||{};
 const key=location.hash.slice(1), stages=['Pago recibido','En preparación','Despachado','Entregado'];
 const titles=['Hemos recibido tu pedido','Estamos preparando tu pedido','Tu pedido está en camino','Tu pedido fue entregado'];
 const messages=['El pago fue registrado.','Nuestro equipo está preparando tu pedido.','Tu pedido figura como despachado.','Tu pedido figura como entregado. Gracias por confiar en Solucar Más.'];
 let loading=false;
 async function refresh(){
  if(loading)return; loading=true; $('refresh').disabled=true;
  try{
   if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key)||!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(conf.url||'')||!conf.publishableKey)throw Error('Enlace no disponible. Abre el enlace completo desde tu correo.');
   const r=await fetch(conf.url.replace(/\/$/,'')+'/functions/v1/webpay?accion=seguimiento-publico',{method:'POST',headers:{apikey:conf.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({key}),cache:'no-store',referrerPolicy:'no-referrer'});
   const d=await r.json();const i=stages.indexOf(d.stage);if(!r.ok||!d.ok||i<0)throw Error(r.status===404?'El enlace no existe o la prueba expiró.':'No pudimos consultar el pedido. Intenta nuevamente.');
   $('demo').hidden=!d.simulation;$('headline').textContent=titles[i];$('message').textContent=d.simulation?'Estado ficticio de un pedido de prueba.':messages[i];$('order').textContent=d.order;
   $('steps').replaceChildren();stages.forEach((s,n)=>{const li=document.createElement('li'),dot=document.createElement('span');dot.textContent=n<i?'✓':n===i?'●':String(n+1);li.className=n<i?'done':n===i?'current':'';if(n===i)li.setAttribute('aria-current','step');li.append(dot,document.createTextNode(s));$('steps').append(li)});
   $('date').textContent=d.updated?'Último cambio: '+new Date(d.updated).toLocaleString('es-CL',{timeZone:'America/Santiago'}):'Estado inicial del pedido.';$('details').hidden=false;
  }catch(e){$('headline').textContent='Seguimiento no disponible';$('message').textContent=e.message||'Intenta nuevamente.';$('details').hidden=true;$('demo').hidden=true;}
  finally{loading=false;$('refresh').disabled=false;}
 }
 $('refresh').addEventListener('click',refresh);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});refresh();setInterval(()=>{if(!document.hidden)refresh()},30000);
})();
