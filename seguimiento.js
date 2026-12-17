'use strict';
(()=>{
 const $=id=>document.getElementById(id), conf=window.SOLUCAR_AUTH_CONFIG||{};
 const key=location.hash.slice(1), stages=['Pago recibido','En preparación','Listo para despacho','Despachado','Entregado','Entrega no concretada'];
 const titles=['Hemos recibido tu pedido','Estamos preparando tu pedido','Tu pedido está listo','Tu pedido está en camino','Tu pedido fue entregado','Entrega por reprogramar'];
 const messages=['El pago fue registrado.','Nuestro equipo está preparando tu pedido.','Los productos están listos para el reparto.','Tu pedido está en reparto.','Tu pedido figura como entregado. Gracias por confiar en Solucar Más.','No se pudo concretar la entrega. Contacta a Solucar Más para coordinar un nuevo intento.'];
 let loading=false;
 async function refresh(){
  if(loading)return; loading=true; $('refresh').disabled=true;
  try{
   if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key)||!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(conf.url||'')||!conf.publishableKey)throw Error('Enlace no disponible. Abre el enlace completo desde tu correo.');
   const r=await fetch(conf.url.replace(/\/$/,'')+'/functions/v1/webpay?accion=seguimiento-publico',{method:'POST',headers:{apikey:conf.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({key}),cache:'no-store',referrerPolicy:'no-referrer'});
   const d=await r.json();const i=stages.indexOf(d.stage);if(!r.ok||!d.ok||i<0)throw Error(r.status===404?'El enlace no existe o la prueba expiró.':'No pudimos consultar el pedido. Intenta nuevamente.');
   $('demo').hidden=!d.simulation;$('headline').textContent=titles[i];$('message').textContent=d.simulation?'Estado ficticio de un pedido de prueba.':messages[i];$('order').textContent=d.order;
   $('blueTracking').replaceChildren();
   const pickup=!d.simulation && d.method==='retiro';
   if(pickup){
     $('blueTracking').textContent='Retiro en tienda · Sin costo';
     if(i===2||i===3){$('headline').textContent='Tu pedido está listo para retirar';$('message').textContent='Coordina tu visita con Solucar Más antes de ir.';}
   }
   if(!d.simulation&&d.method==='solucar_rm') $('blueTracking').textContent='Despacho Solucar Más · Pagado';
   if(!d.simulation && (d.bluePorPagar||d.method==='blue')){
    $('blueTracking').textContent=d.method==='blue'?'Blue Express a domicilio · Envío pagado':'Blue Express a domicilio · Envío por pagar';
    if(!d.blueExpress) $('blueTracking').append(' · El número de seguimiento aparecerá aquí cuando Solucar Más registre el envío.');
    if(i===2) $('message').textContent='Tu pedido está preparado para entregarlo a Blue Express.';
    if(i===3) $('message').textContent='Tu pedido está en camino con Blue Express.';
   }
   if(!d.simulation && d.blueExpress) SolucarBlue.show($('blueTracking'),'Blue Express: '+d.blueExpress);
   $('steps').replaceChildren();stages.forEach((s,n)=>{const li=document.createElement('li'),dot=document.createElement('span');if(pickup&&n===3)return;if(pickup&&n===2)s='Listo para retiro';if(n===5&&i!==5)return;if(i===5&&n===4)return;dot.textContent=n===i?'●':i!==5&&n<i?'✓':String(pickup&&n>3?n:n+1);li.className=n===i?'current':i!==5&&n<i?'done':'';if(n===i)li.setAttribute('aria-current','step');li.append(dot,document.createTextNode(s));$('steps').append(li)});
   $('date').textContent=d.updated?'Último cambio: '+new Date(d.updated).toLocaleString('es-CL',{timeZone:'America/Santiago'}):'Estado inicial del pedido.';$('details').hidden=false;
  $('refresh').hidden=false;$('accountLink').hidden=true;
  }catch(e){const sinEnlace=/Enlace no disponible|no existe/.test(e.message||'');$('refresh').hidden=sinEnlace;$('accountLink').hidden=!sinEnlace;$('headline').textContent='Seguimiento no disponible';$('message').textContent=e.message||'Intenta nuevamente.';$('details').hidden=true;$('demo').hidden=true;}
  finally{loading=false;$('refresh').disabled=false;}
 }
 $('refresh').addEventListener('click',refresh);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});refresh();setInterval(()=>{if(!document.hidden)refresh()},30000);
})();
