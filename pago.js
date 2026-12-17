/* SOLUCAR MÁS · Pago por tarjeta. Precios cargados desde Supabase y validados nuevamente en el servidor. */
'use strict';
(() => {
  const CART_KEY='solucar-cart-v3', THEME_KEY='solucar-theme', PENDING_KEY='solucar-webpay-orden-pendiente';
  const $ = selector => document.querySelector(selector);
  const money = n => new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(n);
  const form=$('#paymentForm'), statusNode=$('#paymentStatus'), submit=form?.querySelector('button[type="submit"]');
  let loadState='loading',loadSerial=0,retryTimer=null,retryCount=0;const RETRY_DELAYS=[5000,15000,30000,60000,120000];
  let products=[],cart={},lines=[],ready=false,missingProduct=false,delivery=null,discount=0,appliedCode=''; const subtotal=()=>lines.reduce((sum,p)=>sum+p.price*p.qty,0);
  function totals(){ $('#subtotalLine').hidden=!discount; $('#paymentTotal').textContent=money(subtotal()); if($('#finalTotal'))$('#finalTotal').textContent=money(subtotal()-discount); if($('#discountLine'))$('#discountLine').hidden=!discount; if($('#discountValue'))$('#discountValue').textContent='−'+money(discount); }
  let paying=false, shippingState='loading', blueAvailable=false;
  const normalizeTown = s => String(s||'').trim().toLocaleLowerCase('es-CL').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const coveredTown = () => delivery?.communes.find(c=>normalizeTown(c)===normalizeTown($('#orderTown').value));
  function shippingMethod(){
    if(shippingState!=='open')return '';
    if(blueAvailable && $('#shipBlue').checked)return 'blue_por_pagar';
    return $('#shipLocal').checked?'propio':'';
  }
  function canPay(){
    return ready && lines.length>0 && !missingProduct && shippingState==='open' &&
      !!coveredTown() && !!shippingMethod();
  }
  function quoteLink(method){
    const products=lines.map(p=>p.qty+' × '+p.name).join(', ').slice(0,600);
    const via=method==='blue_por_pagar'?' con envío por pagar de Blue Express':method==='propio'?' con reparto de Solucar Más':'';
    const text='Hola, Solucar Más. ¿Me confirman la disponibilidad, el costo y el plazo de entrega'+via+' para este pedido? '+products;
    return 'https://wa.me/56922524480?text='+encodeURIComponent(text);
  }
  function displayShipping(){
    const open=shippingState==='open', loading=shippingState==='loading';
    const method=shippingMethod(), blue=method==='blue_por_pagar';
    const town=$('#orderTown').value.trim(), outside=!!town && !coveredTown();
    form.hidden=!open;
    $('#deliveryPause').hidden=open;
    $('#pauseBody').hidden=loading;
    $('#totalCaption').textContent=open?'Total en Webpay':'Total de productos';
    $('#shippingChat').href=quoteLink('');
    if(!open){
      const error=shippingState==='error';
      $('#pauseTitle').textContent=loading?'Consultando opciones de entrega…':error?'No pudimos verificar el despacho':'Compras en línea en pausa';
      $('#pauseReason').textContent=error?'Tu carrito sigue guardado. Vuelve a intentarlo o escríbenos para consultar el envío.':'Tu carrito sigue guardado. Escríbenos para confirmar el costo y la disponibilidad del envío antes de comprar.';
      $('#shippingSummary').textContent=loading?'Consultando…':'Por confirmar';
      $('#shippingPayment').textContent='El total incluye solo los productos.';
    }else{
      $('#shipBlue').disabled=!blueAvailable;
      $('#blueAvailability').hidden=blueAvailable;
      $('#blueAvailability').textContent='No disponible en línea por ahora';
      $('#methodLegend').textContent=blueAvailable?'Elige quién entrega tu pedido':'Método de entrega';
      $('#blueConsent').hidden=!blue;
      $('#shippingSummary').textContent=outside?'Sin cobertura':blue?'Blue Express · Por pagar':method?'Reparto de Solucar Más':'Elige un método';
      $('#shippingPayment').textContent=blue?'El destinatario paga el envío a Blue Express.':'El envío se paga aparte.';
      $('#townHelp').textContent=outside?'No hay despacho en línea para esta comuna. Consulta por WhatsApp.':town?'Comuna habilitada por Solucar Más.':'Escribe para buscar una comuna con despacho.';
      $('#townHelp').classList.toggle('outside',outside);
      $('#shippingQuote').href=quoteLink(method);
      $('#deliveryTerms').textContent=outside?'Confirma si podemos coordinar otra forma de entrega.':blue?'Solo a domicilio. Confirma el precio, el plazo y si podemos enviar este repuesto antes de pagar.':method?
        'Plazo estimado de '+delivery.min_days+' a '+delivery.max_days+' días corridos. '+(delivery.delivery_terms||''):
        'Consulta el valor del envío antes de pagar.';
    }
    if(submit)submit.disabled=paying||!canPay();
  }
  $('#deliveryChoices').addEventListener('change',()=>{
    try{sessionStorage.setItem('sm-envio-v1',shippingMethod());}catch{}
    $('#purchaseConsent').checked=false;
    displayShipping();
  });
  $('#orderTown').addEventListener('input',()=>{
    $('#purchaseConsent').checked=false;
    displayShipping();
  });
  window.addEventListener('pageshow', displayShipping);
  async function checkBlue(){
    // Un servidor anterior no guarda la elección de Blue Express.
    const ctl=new AbortController(), timer=setTimeout(()=>ctl.abort(),6000);
    try{
      const response=await fetch(config.url.replace(/\/$/,'')+'/functions/v1/webpay?accion=metodos-envio',
        {headers:{apikey:config.publishableKey},cache:'no-store',signal:ctl.signal});
      return response.ok && (await response.json()).bluePorPagar===true;
    }catch{return false;}
    finally{clearTimeout(timer);}
  }
  async function loadDelivery(){
    shippingState='loading';
    delivery=null;
    blueAvailable=false;
    displayShipping();
    const ctl=new AbortController(), timer=setTimeout(()=>ctl.abort(),12000);
    try{
      const {data,error}=await auth.rpc('sm_ops_public_settings').abortSignal(ctl.signal);
      if(error||!data||typeof data.enabled!=='boolean')throw Error();
      if(!data.enabled||!Array.isArray(data.communes)||!data.communes.length){
        shippingState='paused';
        return;
      }
      delivery=data;
      const towns=[...new Set(data.communes)].sort((a,b)=>a.localeCompare(b,'es-CL'));
      $('#comunasPago').replaceChildren(...towns.map(name=>new Option(name,name)));
      blueAvailable=await checkBlue();
      let saved='';
      try{saved=sessionStorage.getItem('sm-envio-v1')||'';}catch{}
      $('#shipBlue').checked=blueAvailable && saved==='blue_por_pagar';
      $('#shipLocal').checked=!blueAvailable || saved==='propio';
      $('#purchaseConsent').checked=false;
      shippingState='open';
    }catch{shippingState='error';}
    finally{clearTimeout(timer);displayShipping();}
  }
  $('#retryDelivery').addEventListener('click',loadDelivery);
  async function applyCoupon(){discount=0;appliedCode='';totals();const code=$('#orderCoupon').value.trim().toUpperCase();if(!code){$('#couponStatus').textContent='Cupón eliminado.';return;}try{const {data,error}=await auth.rpc('sm_ops_coupon_quote',{p_code:code,p_subtotal:subtotal()});if(error||!Number.isInteger(data)||data<0)throw Error('Cupón inválido, vencido o compra inferior al mínimo.');if($('#orderCoupon').value.trim().toUpperCase()!==code)return;discount=data;appliedCode=code;$('#couponStatus').textContent='Descuento aplicado: '+money(discount);}catch(e){$('#couponStatus').textContent=e.message;}totals();}
  $('#applyCoupon')?.addEventListener('click',applyCoupon);$('#orderCoupon')?.addEventListener('input',()=>{discount=0;appliedCode='';totals();$('#couponStatus').textContent='Presiona Aplicar cupón.';});
  const config=window.SOLUCAR_AUTH_CONFIG||{};
  const auth = window.supabase?.createClient && config.url && config.publishableKey ? window.supabase.createClient(config.url,config.publishableKey) : null;
  async function showAccount(){
    try{const {data}=await auth.auth.getSession();if(data.session?.user?.email_confirmed_at){$('#checkoutAccount').textContent='Compra asociada a tu cuenta. Podrás verla en Mis pedidos.';if(!$('#orderEmail').value)$('#orderEmail').value=data.session.user.email||'';const {data:profile}=await auth.from('customer_profiles').select('full_name,phone,comuna,shipping_address').eq('id',data.session.user.id).maybeSingle();if(profile){if(profile.shipping_address){$('#deliveryTerms').dataset.savedAddress=profile.shipping_address;const n=document.createElement('p');n.className='pay-help';n.textContent='Dirección guardada en tu perfil (verifica y separa calle y número): '+profile.shipping_address;$('#orderStreet').parentElement.append(n);}for(const [id,val] of [['#orderName',profile.full_name],['#orderTown',profile.comuna],['#orderRecipient',profile.full_name]])if(!$(id).value)$(id).value=val||'';}}}catch{}
  }
  function inform(message,kind=''){
    if(!statusNode)return;
    statusNode.textContent=message;
    statusNode.style.color=kind==='error'?'#f25b70':kind==='success'?'#3bbe94':'';
  }
  function refreshCart(){
    try{cart=JSON.parse(localStorage.getItem(CART_KEY)||'{}')}catch{cart={}};
    if(!cart||typeof cart!=='object'||Array.isArray(cart))cart={};
    lines=products.filter(p=>Number.isInteger(cart[p.id])&&cart[p.id]>0&&cart[p.id]<=20)
      .map(p=>({...p,qty:cart[p.id]}));
    // Tres estados distintos: cargando / error (catalogState) · carrito vacío (emptyPaymentCart) · listo (paymentContent).
    $('#emptyPaymentCart').hidden=!(ready&&lines.length===0);
    $('#paymentContent').hidden=!(ready&&lines.length>0);
    paintLoadState();
    const badge=$('#cartBadge');if(badge){badge.textContent=ready?lines.reduce((sum,p)=>sum+p.qty,0):Object.values(cart).filter(q=>Number.isInteger(q)&&q>0&&q<=20).reduce((a,b)=>a+b,0);badge.dataset.count=badge.textContent} // sin catálogo se muestra lo guardado
    if(badge){const opener=$('#cartOpen');if(opener)opener.setAttribute('aria-label','Abrir carrito de compras, '+badge.textContent+(badge.textContent==='1'?' producto':' productos'))}
    const root=$('#paymentItems');root.replaceChildren();
    for(const p of lines){
      const row=document.createElement('div');row.className='pay-item';
      row.style.cssText='display:flex;justify-content:space-between;gap:16px;padding:12px 0;border-bottom:1px solid var(--line)';
      const label=document.createElement('span');label.textContent=`${p.name} × ${p.qty}`;
      const amount=document.createElement('strong');amount.textContent=money(p.qty*p.price);
      row.append(label,amount);root.append(row);
    }
    discount=0;appliedCode='';totals();
    displayShipping();
  }
  function paintLoadState(message){
    const box=$('#catalogState');if(!box)return;
    box.hidden=loadState==='ready';box.dataset.state=loadState;box.setAttribute('role',loadState==='error'?'alert':'status');
    if(loadState==='loading'){$('#catalogStateTitle').textContent='Verificando tu pedido…';$('#catalogStateText').textContent='Estamos consultando los precios vigentes de los productos de tu carrito.';}
    else if(loadState==='error'&&message!==undefined){$('#catalogStateTitle').textContent='No pudimos cargar el catálogo';$('#catalogStateText').textContent=message;}
    $('#catalogRetry').hidden=loadState!=='error';$('#catalogBack').hidden=loadState!=='error';
  }
  function scheduleRetry(){
    clearTimeout(retryTimer);if(retryCount>=RETRY_DELAYS.length)return '';
    const ms=RETRY_DELAYS[retryCount++];retryTimer=setTimeout(()=>{if(loadState==='error')loadProducts()},ms);
    return ' Reintentaremos automáticamente en '+Math.round(ms/1000)+' segundos.';
  }
  $('#catalogRetry')?.addEventListener('click',()=>{retryCount=0;loadProducts()});
  window.addEventListener('online',()=>{if(loadState==='error'){retryCount=0;loadProducts()}});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&loadState==='error')loadProducts()});
  async function loadProducts(){
    const serial=++loadSerial;clearTimeout(retryTimer);
    if(loadState!=='ready'){loadState='loading';ready=false;paintLoadState();}
    inform('Verificando los precios actualizados de tu pedido…');
    if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(config.url||'')||!config.publishableKey){
      loadState='error';ready=false;refreshCart();paintLoadState('La conexión con el catálogo no está configurada. Tu carrito sigue guardado en este navegador; escríbenos por WhatsApp para completar la compra.');inform('');return;
    }
    const ctrl=new AbortController(), timeout=setTimeout(()=>ctrl.abort(),15000);
    try{
      let inputCart={};try{inputCart=JSON.parse(localStorage.getItem(CART_KEY)||'{}')}catch{}
      if(!inputCart||typeof inputCart!=='object'||Array.isArray(inputCart))inputCart={};
      const ids=Object.keys(inputCart).filter(id=>/^[a-z0-9-]{3,50}$/.test(id)&&Number.isInteger(inputCart[id])&&inputCart[id]>=1&&inputCart[id]<=20);
      if(ids.length>8)throw Object.assign(Error('El pedido admite hasta 8 productos distintos. Vuelve al carrito.'),{permanent:true});
      let rows=[];
      if(ids.length){
        const url=config.url.replace(/\/$/,'')+'/rest/v1/store_products?select=id,name,price_clp,active&active=eq.true&id=in.('+ids.join(',')+')';
        const response=await fetch(url,{headers:{apikey:config.publishableKey},signal:ctrl.signal,cache:'no-store'});
        if(!response.ok)throw Error(`No se pudo obtener el catálogo (HTTP ${response.status}).`);
        rows=await response.json();if(!Array.isArray(rows))throw Error('Respuesta inesperada del catálogo.');
      }
      if(serial!==loadSerial)return;
      products=rows.filter(p=>/^[a-z0-9-]{3,50}$/.test(p.id)&&Number.isInteger(p.price_clp)&&p.price_clp>0)
        .map(p=>({id:p.id,name:p.name,price:p.price_clp}));
      ready=true;loadState='ready';retryCount=0;
      let currentCart={};try{currentCart=JSON.parse(localStorage.getItem(CART_KEY)||'{}')}catch{}
      missingProduct=Object.keys(currentCart||{}).some(id=>currentCart[id]>0&&!products.some(p=>p.id===id));
      refreshCart();
      inform(missingProduct?'Uno o más productos del carrito ya no están disponibles. Vuelve a la tienda y actualiza tu carrito antes de pagar.':'',missingProduct?'error':'');
    }catch(err){
      if(serial!==loadSerial)return;
      // El carrito (localStorage) NO se modifica: al volver el servicio se recupera tal cual.
      ready=false;loadState='error';refreshCart();
      const detail=err.name==='AbortError'?'El servicio tardó demasiado en responder.':(err.message||'');
      paintLoadState('No pudimos verificar los precios vigentes, así que el pago está bloqueado por seguridad. Tu carrito sigue guardado. '+detail+(err.permanent?'':scheduleRetry()));
      inform('');
    }
    finally{clearTimeout(timeout)}
  }
  function normalizePhone(raw,country){
    const code=String(country||'+56'),prefix=code.replace(/\D/g,'');
    let digits=String(raw||'').replace(/\D/g,'');
    if(prefix&&digits.startsWith(prefix)&&digits.length>prefix.length+6)digits=digits.slice(prefix.length);
    if(code==='+56'&&digits.startsWith('09'))digits=digits.slice(1);
    return (code+' '+digits).trim();
  }
  function configureNavigation(){
    let theme;try{theme=localStorage.getItem(THEME_KEY)}catch{}
    if(theme==='dark'||theme==='light')document.documentElement.dataset.theme=theme;
    $('#themeToggle')?.addEventListener('click',()=>{const next=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=next;try{localStorage.setItem(THEME_KEY,next)}catch{}});
    $('#accountOpen')?.addEventListener('click',()=>location.href='cuenta.html');
    $('#cartOpen')?.addEventListener('click',()=>location.href='tienda.html');
  }
  async function checkout(event){
    event.preventDefault();if(paying||!form.reportValidity())return;
    if(shippingState!=='open')return inform('El pago en línea no está disponible.','error');
    if(!ready)return inform('El catálogo todavía no está disponible.','error');
    if(missingProduct)return inform('Tu carrito contiene un producto que ya no está disponible. Actualízalo antes de pagar.','error');
    if(!lines.length)return inform('El carrito está vacío o los productos ya no están disponibles.','error');
    const customer=Object.fromEntries(new FormData(form).entries());delete customer.medio_pago;delete customer.acepta_condiciones;
    if(!shippingMethod()||customer.metodo_envio!==shippingMethod())return inform('Selecciona una modalidad de entrega.','error');
    customer.telefono=normalizePhone(customer.telefono,$('#orderPhoneCountry')?.value);
    customer.comuna=coveredTown()||'';
    if(!delivery.communes.some(c=>c.toLocaleLowerCase('es-CL')===customer.comuna.toLocaleLowerCase('es-CL')))return inform('La comuna seleccionada no está en la cobertura aprobada.','error');
    if($('#orderCoupon').value.trim().toUpperCase()!==appliedCode)return inform('Aplica el cupón o elimina el código antes de pagar.','error');
    if(customer.telefono.replace(/\D/g,'').length<8)return inform('Revisa el número de teléfono.','error');
    const checkoutUrl=config.url.replace(/\/$/,'')+'/functions/v1/webpay?accion=iniciar';
    paying=true;submit.disabled=true;inform('Conectando de forma segura con Transbank…');
    const ctl=new AbortController(),timeout=setTimeout(()=>ctl.abort(),20000);
    try{
      const headers={'Content-Type':'application/json',apikey:config.publishableKey};
      if(auth){const {data,error}=await auth.auth.getSession();if(error)throw Error('No se pudo comprobar tu sesión. Vuelve a iniciar sesión.');if(data.session?.access_token)headers.Authorization='Bearer '+data.session.access_token;}
      const response=await fetch(checkoutUrl,{method:'POST',mode:'cors',signal:ctl.signal,
        headers,
        body:JSON.stringify({customer,deliveryConsent:$('#purchaseConsent').checked,coupon:appliedCode,expectedDiscount:discount,items:lines.map(p=>({id:p.id,qty:p.qty,expectedPrice:p.price}))})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok||data.ok!==true){
        if(response.status===409){await loadProducts();throw Error(data.error||'El catálogo cambió. Revisa el nuevo total antes de pagar.')}
        throw Error(data.error||`No se pudo iniciar el pago (HTTP ${response.status}).`);
      }
      const redirect=new URL(data.url);
      if(redirect.protocol!=='https:'||!new Set(['webpay3g.transbank.cl','webpay3gint.transbank.cl']).has(redirect.hostname)||!/^[A-Za-z0-9._-]{20,256}$/.test(data.token||''))
        throw Error('Transbank devolvió una respuesta de redirección inválida.');
      try{sessionStorage.setItem(PENDING_KEY,JSON.stringify({pedido:data.pedido,cart}))}catch{}
      const post=document.createElement('form');post.method='POST';post.action=redirect.href;
      const hidden=document.createElement('input');hidden.type='hidden';hidden.name='token_ws';hidden.value=data.token;
      post.append(hidden);document.body.append(post);inform('Abriendo la plataforma segura de Transbank…');post.submit();
    }catch(err){inform((err.name==='AbortError'?'Tiempo de espera agotado; el estado del pago no pudo comprobarse.':err.message||'No se pudo conectar.')+' Si ya autorizaste un pago, consulta con la tienda antes de reintentarlo.','error')}
    finally{clearTimeout(timeout);paying=false;submit.disabled=!canPay()}
  }
  configureNavigation();
  if(submit){submit.textContent='Continuar a Webpay →';submit.disabled=true}
  form?.addEventListener('submit',checkout);loadDelivery();
  refreshCart();loadProducts();showAccount().then(()=>{displayShipping();form.dispatchEvent(new Event("input"));});
})();
