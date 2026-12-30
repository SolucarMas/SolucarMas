/* SOLUCAR MÁS · Pago por tarjeta. Precios cargados desde Supabase y validados nuevamente en el servidor. */
'use strict';
(() => {
  const CART_KEY='solucar-cart-v3', PENDING_KEY='solucar-webpay-orden-pendiente';
  const $ = selector => document.querySelector(selector);
  const money = n => new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(n);
  const form=$('#paymentForm'), statusNode=$('#paymentStatus'), submit=form?.querySelector('button[type="submit"]');
  let loadState='loading',loadSerial=0,retryTimer=null,retryCount=0;const RETRY_DELAYS=[5000,15000,30000,60000,120000];
  let products=[],cart={},lines=[],ready=false,missingProduct=false,delivery=null,discount=0,appliedCode=''; const subtotal=()=>lines.reduce((sum,p)=>sum+p.price*p.qty,0);
  let deliverySerial=0;
  let paying=false,shippingState='loading',quoteSeq=0,fee=null,quotedKey='',pendingKey='',timer,clock,controller;
  const method=()=>form.querySelector('input[name="metodo_envio"]:checked')?.value||'';
  const normalizeTown=s=>String(s||'').trim().toLocaleLowerCase('es-CL').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const rm='Metropolitana de Santiago';
  const towns=()=>delivery?.regions?.[$('#orderRegion').value]||[];
  const sameTown=(a,b)=>normalizeTown(a)===normalizeTown(b);
  const coveredTown=()=>towns().find(c=>sameTown(c,$('#orderTown').value))||'';
  /* La comuna indica la región. El autocompletado del navegador suele dejar otra región, o ninguna, y el envío quedaba
     «Por calcular». La región se corrige sola salvo que la haya elegido el comprador: ahí se le ofrece el cambio. */
  let regionPicked=false;
  const completions=()=>{const n=normalizeTown($('#orderTown').value);return n?towns().filter(c=>normalizeTown(c).startsWith(n)):[];};
  const regionOf=town=>{
    const found=normalizeTown(town)?Object.entries(delivery?.regions||{}).filter(([,list])=>list.some(c=>sameTown(c,town))):[];
    return found.length===1?found[0][0]:'';
  };
  const filledByBrowser=node=>{try{return node.matches(':autofill');}catch{return false;}};
  function matchRegion(asked=false){
    if(method()==='solucar_rm'||coveredTown()||(!asked&&(regionPicked||completions().length)))return;
    const region=regionOf($('#orderTown').value);
    if(region){$('#orderRegion').value=region;regionPicked=false;}
  }
  const items=()=>lines.map(p=>({id:p.id,qty:p.qty,expectedPrice:p.price}));
  const params=()=>({method:method(),region:method()==='retiro'?'':$('#orderRegion').value,town:method()==='retiro'?'':coveredTown(),items:items()});
  const key=()=>JSON.stringify(params());
  const priced=()=>fee!==null&&quotedKey===key();
  const canPay=()=>ready&&lines.length>0&&!missingProduct&&shippingState==='open'&&priced();
  function totals(){
    $('#subtotalLine').hidden=false;
    $('#paymentTotal').textContent=money(subtotal());
    $('#discountLine').hidden=!discount;
    $('#discountValue').textContent='−'+money(discount);
    $('#feeLabel').textContent=!method()?'Entrega':method()==='retiro'?'Retiro en tienda':method()==='blue'?'Blue Express':'Despacho Solucar Más';
    $('#feeAmount').textContent=priced()?($('#collect').checked?'Por pagar':fee===0?'Gratis':money(fee)):$('#collectBox').hidden?(pendingKey?'Calculando…':'Por calcular'):'Por confirmar';
    $('#finalTotal').textContent=priced()?money(subtotal()-discount+fee):'Por calcular';$('#finalTotal').classList.toggle('por-calcular',!priced());
    submit.disabled=paying||!canPay();
  }
  function resetQuote(){
    deliveryDate='';clearTimeout(timer);controller?.abort();quoteSeq++;pendingKey='';quotedKey='';fee=null;
    $('#purchaseConsent').checked=false;
    $('#blueCost').textContent='Según destino';$('#collect').checked=false;$('#collectBox').hidden=true;
  }
  function showNotice(message,retry=false){
    $('#paymentNotice').hidden=!message;
    $('#noticeText').textContent=message;
    $('#retryDelivery').hidden=!retry;
  }
  let today=true,deliveryDate='';
  function setWindow(open){
    today=open;
    $('#shipRM').disabled=false;
    $('#rmHours').textContent=open?'Entrega hoy en la RM si pides antes de las 12:00':'Desde las 12:00, entrega mañana en la RM';
  }
  function setTowns(){
    const list=$('#orderRegion').value?towns():Object.values(delivery?.regions||{}).flat().sort((a,b)=>a.localeCompare(b,'es-CL'));
    $('#comunasPago').replaceChildren(...list.map(c=>new Option(c,c)));
  }
  function townProblem(){
    const field=$('#orderTown'),typed=field.value.trim(),n=normalizeTown(typed);
    if(!typed||!delivery||coveredTown())return null;
    if(document.activeElement===field&&Object.values(delivery.regions).flat().some(c=>normalizeTown(c).startsWith(n)))return null; // aún está escribiendo
    const near=completions();
    if(near.length)return {text:'Escribe la comuna completa: '+near.slice(0,3).join(', ')+'.'};
    const region=regionOf(typed);
    if(region){
      const name=delivery.regions[region].find(c=>sameTown(c,typed));
      if(method()==='solucar_rm')return {text:'Este despacho es solo para la Región Metropolitana.',fix:'Enviar a '+name+' por Blue Express'};
      return {text:name+' no es de la región elegida.',fix:'Cambiar a '+Array.from($('#orderRegion').options).find(o=>o.value===region)?.text};
    }
    if(delivery.known.some(c=>sameTown(c,typed)))return {text:'Por ahora no enviamos a esa comuna desde el sitio. Elige retiro en tienda o consúltanos por WhatsApp.'};
    return {text:'No encontramos esa comuna. Elige una de la lista.'};
  }
  function showTownHelp(){
    const problem=$('#addressFields').hidden?null:townProblem();
    $('#townHelp').hidden=!problem;
    $('#townHelp').textContent=problem?problem.text:'';
    $('#townHelp').classList.toggle('outside',!!problem);
    $('#townFix').hidden=!problem?.fix;
    $('#townFix').textContent=problem?.fix||'';
  }
  function displayShipping(){
    const pickup=method()==='retiro'||!method(),local=method()==='solucar_rm';
    $('#addressFields').hidden=pickup;
    $('#addressFields').disabled=pickup;
    $('#orderRegion').disabled=local;
    if(local){$('#orderRegion').value=rm;regionPicked=false;}
    setTowns();
    showTownHelp();
    const texts={loading:'Verificando disponibilidad…',paused:'La tienda tiene los pagos en línea desactivados.',error:'No se pudo verificar la entrega. Tu carrito sigue guardado.'};
    if(shippingState!=='open'){showNotice(texts[shippingState]||'',shippingState!=='loading');totals();return;}
    const p=params(), k=key();
    if(priced()||pendingKey===k||(!$('#collectBox').hidden&&$('#collect').dataset.quote===k)){totals();return;}
    resetQuote();
    const description=lines.map(p=>p.qty+' × '+p.name).join(', ').slice(0,600);
    $('#shippingChat').href='https://wa.me/56922524480?text='+encodeURIComponent('Hola, quiero consultar '+(pickup?'el retiro de mi pedido':'el envío '+(p.method==='blue'?'por Blue Express ':'')+(p.town?'a '+p.town:''))+' para '+description);
    showNotice('');
    $('#deliveryTerms').textContent=!p.method?'Elige una opción de entrega.':pickup?'Retira tu pedido cuando confirmemos que está listo.':local?'Disponible solo para comunas de la Región Metropolitana.':'Selecciona región y comuna para calcular tu envío a domicilio.';
    $('#shippingPayment').textContent=!p.method?'Elige cómo recibir tu pedido.':pickup?'Retiro sin costo.':p.town?'El envío se suma al total antes de pagar.':'Elige tu comuna y verás el total con envío.';
    totals();
    if(!ready||!lines.length||missingProduct||!p.method||(!pickup&&(!p.region||!p.town)))return;
    const seq=quoteSeq;
    pendingKey=k;
    $('#feeAmount').textContent='Calculando…';
    timer=setTimeout(async()=>{
      controller=new AbortController();
      const current=controller,timeout=setTimeout(()=>current.abort(),10000);
      try{
        const response=await fetch(config.url.replace(/\/$/,'')+'/functions/v1/webpay?accion=cotizar-envio',{method:'POST',headers:{apikey:config.publishableKey,'Content-Type':'application/json'},body:JSON.stringify(p),signal:controller.signal,cache:'no-store'});
        const data=await response.json();
        if(seq!==quoteSeq||key()!==k)return;
        if(typeof data.rmOpen==='boolean')setWindow(data.rmOpen);
        if(data.collect===true&&p.method==='blue'){
          $('#deliveryTerms').textContent='Aún no tenemos una tarifa confirmada para este pedido. Consulta el valor y la cobertura por WhatsApp antes de elegir envío por pagar.';
          $('#collectBox').hidden=false;$('#blueCost').textContent='Por confirmar';
          $('#shippingPayment').textContent='El envío se paga a Blue Express al recibir. Webpay cobra solo los productos.';
          $('#collect').dataset.quote=k;
          return;
        }
        if(!response.ok||!data.ok||!Number.isInteger(data.fee)||data.fee<0){showNotice(data.error||'Tarifa no disponible.',true);return;}
        fee=data.fee;quotedKey=k;if(local)deliveryDate=data.window;
        if(p.method==='blue')$('#blueCost').textContent=money(fee);
        $('#deliveryTerms').textContent=pickup?data.terms:local?'Entrega '+(today?'hoy':'mañana')+' ('+deliveryDate+') en tu domicilio.':(data.estimated?'Estimación con medidas referenciales':'Tarifa a domicilio')+' ('+(data.packages?.length>1?data.packages.length+' paquetes':'talla '+data.size)+'). El envío está incluido en el total.';
        if(p.method==='blue'&&data.packages?.length>1){
          const groups=new Map();
          for(const box of data.packages){
            const label='talla '+box.size+' a '+money(box.fee);
            groups.set(label,(groups.get(label)||0)+1);
          }
          $('#deliveryTerms').textContent+=' '+Array.from(groups,([label,n])=>n+' × '+label).join(' + ')+'.';
        }
        $('#shippingPayment').textContent=pickup?'Retiro sin costo.':'El total incluye el despacho. No pagas al recibir.';
      }catch{if(seq===quoteSeq)showNotice('No pudimos comprobar la tarifa. Inténtalo de nuevo.',true);}
      finally{clearTimeout(timeout);if(seq===quoteSeq){pendingKey='';totals();}}
    },pickup?0:220);
  }
  async function loadDelivery(){
    const attempt=++deliverySerial;clearTimeout(clock);resetQuote();shippingState='loading';displayShipping();
    const ctl=new AbortController(),timeout=setTimeout(()=>ctl.abort(),12000);
    try{
      const [settings,result]=await Promise.all([auth.rpc('sm_ops_public_settings').abortSignal(ctl.signal),fetch(config.url.replace(/\/$/,'')+'/functions/v1/webpay?accion=metodos-envio',{headers:{apikey:config.publishableKey},cache:'no-store',signal:ctl.signal})]);
      const d=settings.data,meta=await result.json();
      if(attempt!==deliverySerial)return;
      if(settings.error||!result.ok||!meta.regions||!d||typeof d.enabled!=='boolean')throw Error();
      if(!d.enabled){shippingState='paused';return;}
      const allowed=new Set(d.communes);
      delivery={known:Object.values(meta.regions).flat(),regions:Object.fromEntries(Object.entries(meta.regions).map(([r,list])=>[r,list.filter(c=>allowed.has(c)).sort((a,b)=>a.localeCompare(b,'es-CL'))]))};
      shippingState='open';
      $('#testMode').hidden=meta.modoPago!=='prueba';
      setWindow(meta.rmOpen===true);
      const next=meta.rmOpen?meta.msToCutoff:meta.msToMidnight;
      if(next>0)clock=setTimeout(()=>loadDelivery(),next+50);
    }catch{if(attempt===deliverySerial)shippingState='error';}
    finally{clearTimeout(timeout);if(shippingState==='open')matchRegion();displayShipping();}
  }
  $('#collect').addEventListener('change',()=>{
    if($('#collectBox').hidden||$('#collect').dataset.quote!==key())return;
    const checked=$('#collect').checked;
    fee=checked?0:null;quotedKey=checked?key():'';
    $('#purchaseConsent').checked=false;
    $('#blueCost').textContent=checked?'Por pagar':'Por confirmar';
    totals();
  });
  $('#shippingOptions').addEventListener('change',()=>{matchRegion();resetQuote();displayShipping();});
  $('#orderTown').addEventListener('input',displayShipping);
  $('#orderTown').addEventListener('change',()=>{matchRegion();displayShipping();});
  $('#orderTown').addEventListener('blur',showTownHelp);
  $('#orderRegion').addEventListener('change',()=>{
    regionPicked=!filledByBrowser($('#orderRegion'))&&!!$('#orderRegion').value;
    matchRegion();displayShipping();
  });
  $('#townFix').addEventListener('click',()=>{
    const local=method()==='solucar_rm';
    if(local)$('#shipBlue').checked=true;
    matchRegion(true);displayShipping();
    $(local?'#shipBlue':'#orderRegion').focus({preventScroll:true});
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible'&&!paying&&shippingState==='open'){
      const local=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'America/Santiago'}).format(new Date());
      if((Number(local)<12)!==today)loadDelivery();
    }
  });
  $('#retryDelivery').addEventListener('click',loadDelivery);
  window.addEventListener('pageshow',e=>{if(e.persisted)loadDelivery();});
  async function applyCoupon(){$("#purchaseConsent").checked=false;discount=0;appliedCode='';totals();const code=$('#orderCoupon').value.trim().toUpperCase();if(!code){$('#couponStatus').textContent='Cupón eliminado.';return;}try{const {data,error}=await auth.rpc('sm_ops_coupon_quote',{p_code:code,p_subtotal:subtotal()});if(error||!Number.isInteger(data)||data<0)throw Error('Cupón inválido, vencido o compra inferior al mínimo.');if($('#orderCoupon').value.trim().toUpperCase()!==code)return;discount=data;appliedCode=code;$('#couponStatus').textContent='Descuento aplicado: '+money(discount);}catch(e){$('#couponStatus').textContent=e.message;}totals();}
  $('#applyCoupon')?.addEventListener('click',applyCoupon);$('#orderCoupon')?.addEventListener('input',()=>{$('#purchaseConsent').checked=false;discount=0;appliedCode='';totals();$('#couponStatus').textContent='Presiona Aplicar cupón.';});
  const config=window.SOLUCAR_AUTH_CONFIG||{};
  const auth = window.supabase?.createClient && config.url && config.publishableKey ? window.supabase.createClient(config.url,config.publishableKey) : null;
  async function showAccount(){
    try{const {data}=await auth.auth.getSession();if(data.session?.user?.email_confirmed_at){$('#checkoutAccount').textContent='Compra asociada a tu cuenta. Podrás verla en Mis pedidos.';if(!$('#orderEmail').value)$('#orderEmail').value=data.session.user.email||'';const {data:profile}=await auth.from('customer_profiles').select('full_name,phone,comuna,shipping_address').eq('id',data.session.user.id).maybeSingle();if(profile){if(profile.shipping_address){$('#deliveryTerms').dataset.savedAddress=profile.shipping_address;const n=document.createElement('p');n.className='pay-help';n.textContent='Dirección guardada en tu perfil (verifica y separa calle y número): '+profile.shipping_address;$('#orderStreet').parentElement.append(n);}for(const [id,val] of [['#orderName',profile.full_name],['#orderTown',profile.comuna]])if(!$(id).value)$(id).value=val||'';}}}catch{}
  }
  function inform(message,kind=''){
    if(!statusNode)return;
    statusNode.textContent=message;
    statusNode.classList.toggle('is-error',kind==='error');statusNode.classList.toggle('is-success',kind==='success');
  }
  /* Evita que un código como «5W-30» o la cantidad queden cortados al final de la línea. */
  const whole=text=>{const s=document.createElement('span');s.className='sin-corte';s.textContent=text;return s;};
  const unbroken=name=>name.split(/(\s+)/).map(w=>/-/.test(w)&&/\d/.test(w)&&w.length<=17?whole(w):w);
  /* Miniatura del producto: ayuda a reconocer lo que se está pagando. No interviene en precios ni en el pago. */
  const LOCAL_PHOTOS=new Set(['filter-oil','filter-air','oil-5w30','oil-15w40','pads','bulb','wipers','coolant']);
  function thumbnail(p){
    const box=document.createElement('span');box.className='pay-foto';
    const drawing=()=>{box.innerHTML=window.SMIconos?window.SMIconos.svg(p.category,40):''};
    const src=/^[a-zA-Z0-9_./-]{1,240}$/.test(p.image||'')?config.url.replace(/\/$/,'')+'/storage/v1/object/public/store-products/'+p.image.split('/').map(encodeURIComponent).join('/'):LOCAL_PHOTOS.has(p.id)?'foto-'+p.id+'.webp':'';
    if(!src){drawing();return box.firstChild?box:null;}
    const img=document.createElement('img');img.alt='';img.width=64;img.height=64;img.src=src;img.addEventListener('error',drawing,{once:true});box.append(img);return box;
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
      const picture=thumbnail(p);if(picture)row.append(picture);
      const label=document.createElement('span');label.append(...unbroken(p.name),' ',whole('× '+p.qty));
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
        const url=config.url.replace(/\/$/,'')+'/rest/v1/store_products?select=id,name,category,price_clp,image_path,active&active=eq.true&id=in.('+ids.join(',')+')';
        const response=await fetch(url,{headers:{apikey:config.publishableKey},signal:ctrl.signal,cache:'no-store'});
        if(!response.ok)throw Error(`No se pudo obtener el catálogo (HTTP ${response.status}).`);
        rows=await response.json();if(!Array.isArray(rows))throw Error('Respuesta inesperada del catálogo.');
      }
      if(serial!==loadSerial)return;
      products=rows.filter(p=>/^[a-z0-9-]{3,50}$/.test(p.id)&&Number.isInteger(p.price_clp)&&p.price_clp>0)
        .map(p=>({id:p.id,name:p.name,price:p.price_clp,category:p.category||'',image:p.image_path||''}));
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
  async function checkout(event){
    event.preventDefault();if(paying||!form.reportValidity())return;
    if(shippingState!=='open')return inform('El pago en línea no está disponible.','error');
    if(!ready)return inform('El catálogo todavía no está disponible.','error');
    if(missingProduct)return inform('Tu carrito contiene un producto que ya no está disponible. Actualízalo antes de pagar.','error');
    if(!lines.length)return inform('El carrito está vacío o los productos ya no están disponibles.','error');
    const customer=Object.fromEntries(new FormData(form).entries());delete customer.medio_pago;delete customer.acepta_condiciones;
    customer.receptor=customer.receptor?.trim()||customer.nombre;
    if(!canPay()){displayShipping();return inform('Espera la confirmación del costo de entrega.','error');}
    customer.region=params().region;customer.comuna=params().town;
    customer.telefono=normalizePhone(customer.telefono,$('#orderPhoneCountry')?.value);
    if($('#orderCoupon').value.trim().toUpperCase()!==appliedCode){$('.discount-box').open=true;return inform('Aplica el cupón o elimina el código antes de pagar.','error');}
    if(customer.telefono.replace(/\D/g,'').length<8)return inform('Revisa el número de teléfono.','error');
    const payload={customer,collect:method()==='blue'&&!$('#collectBox').hidden&&$('#collect').checked,deliveryConsent:$('#purchaseConsent').checked,coupon:appliedCode,expectedDiscount:discount,expectedShipping:fee,expectedDelivery:deliveryDate,expectedTotal:subtotal()-discount+fee,items:items()};
    const snapshot=key();
    const checkoutUrl=config.url.replace(/\/$/,'')+'/functions/v1/webpay?accion=iniciar';
    paying=true;submit.disabled=true;submit.textContent='Conectando con Webpay…';inform('Conectando de forma segura con Transbank…');
    const ctl=new AbortController(),timeout=setTimeout(()=>ctl.abort(),20000);
    try{
      const headers={'Content-Type':'application/json',apikey:config.publishableKey};
      if(auth){const {data,error}=await auth.auth.getSession();if(error)throw Error('No se pudo comprobar tu sesión. Vuelve a iniciar sesión.');if(data.session?.access_token)headers.Authorization='Bearer '+data.session.access_token;}
      if(snapshot!==key()||!priced()||!$('#purchaseConsent').checked||payload.expectedDiscount!==discount)throw Error('Revisa el total antes de continuar.');
      const response=await fetch(checkoutUrl,{method:'POST',mode:'cors',signal:ctl.signal,
        headers,
        body:JSON.stringify(payload)});
      const data=await response.json().catch(()=>({}));
      if(!response.ok||data.ok!==true){
        if(response.status===409){resetQuote();await Promise.all([loadDelivery(),loadProducts()]);throw Error(data.error||'El catálogo cambió. Revisa el nuevo total antes de pagar.')}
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
    finally{clearTimeout(timeout);paying=false;submit.disabled=!canPay();submit.textContent='Pagar con Webpay'}
  }
  if(submit){submit.textContent='Pagar con Webpay';submit.disabled=true}
  form?.addEventListener('submit',checkout);loadDelivery();
  refreshCart();loadProducts();showAccount().then(()=>{matchRegion();displayShipping();form.dispatchEvent(new Event("input"));});
})();
