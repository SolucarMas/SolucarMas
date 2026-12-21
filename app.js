/* SOLUCAR MÁS - Sitio estático para GitHub Pages.
   Configura correo, productos y precios antes de publicar ventas reales.
   Para pagos/usuarios reales: conectar servicios backend seguros. */
'use strict';
const SETTINGS={contactEmail:'contacto@solucarmas.cl',cartKey:'solucar-cart-v3',themeKey:'solucar-theme'};
let productList=[];
const linkedQuotes=new Map();
const cartProducts=new Map();
let categoryNames=[],catalogTotal=0;
const PAGE_SIZE=48;
const PRODUCT_PHOTOS={"filter-oil":"foto-filter-oil.webp","filter-air":"foto-filter-air.webp","oil-5w30":"foto-oil-5w30.webp","oil-15w40":"foto-oil-15w40.webp","pads":"foto-pads.webp","bulb":"foto-bulb.webp","wipers":"foto-wipers.webp","coolant":"foto-coolant.webp"};
const icons={
moon:'<path d="M20.5 13A9 9 0 0 1 11 3.5 9 9 0 1 0 20.5 13Z"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',cart:'<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 2h3l3 14h14l2-10H5"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',x:'<path d="m5 5 14 14M19 5 5 19"/>',arrow:'<path d="M5 12h14m-7-7 7 7-7 7"/>',up:'<path d="m5 14 7-7 7 7M12 7v14"/>',bag:'<path d="M4 7h16l-1 14H5L4 7Zm4 0V6a4 4 0 0 1 8 0v1"/>',truck:'<path d="M3 5h11v12H3zM14 10h4l3 3v4h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',package:'<path d="m12 2 9 5-9 5-9-5 9-5Zm-9 5v10l9 5 9-5V7M12 12v10"/>',check:'<circle cx="12" cy="12" r="9"/><path d="m7.5 12 3 3 6-6"/>',shield:'<path d="m12 2 8 4v6c0 5-3 8-8 10-5-2-8-5-8-10V6l8-4Z"/><path d="m9 12 2 2 4-4"/>',filter:'<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M8 8h8M8 12h8M8 16h8"/>',oil:'<path d="M8 3h8v3H8zM7 6h10l2 4v11H5V10l2-4Z"/><path d="M8 13h8M12 10v7"/>',brake:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/>',light:'<path d="M9 18h6m-5 3h4M8 15a7 7 0 1 1 8 0l-1 3H9l-1-3Z"/>',wiper:'<path d="M3 19c7-13 11-13 18 0M5 17l14-9"/>'};
const $=sel=>document.querySelector(sel);
let catalogReady=false;let repaintStore=null;
const catalogConfig=()=>window.SOLUCAR_AUTH_CONFIG||{};
function photoForProduct(p){
 if(p.quoteOnly){
   const symbol=({'Filtros':'filter','Frenos':'brake','Lubricantes':'oil','Iluminación':'light','Accesorios y mantención':'wiper','Ruedas y neumáticos':'brake'})[p.category]||'package';
   return 'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 270"><rect width="400" height="270" fill="#f2f6fa"/><circle cx="200" cy="120" r="72" fill="#e1eaf3"/><g transform="translate(152 72) scale(4)" fill="none" stroke="#173b60" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${icons[symbol]}</g><text x="200" y="222" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" fill="#536b83" letter-spacing="1.2">REFERENCIA DE CATÁLOGO</text></svg>`);
 }

 const config=catalogConfig();
 if(p.imagePath && /^[a-zA-Z0-9_./-]{1,240}$/.test(p.imagePath) && config.url){
   return config.url.replace(/\/$/,'')+'/storage/v1/object/public/store-products/'+p.imagePath.split('/').map(encodeURIComponent).join('/');
 }
 return PRODUCT_PHOTOS[p.id]||'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 270"><rect width="400" height="270" fill="#e7edf3"/><text x="200" y="138" text-anchor="middle" font-size="19" fill="#526175">Imagen próximamente</text></svg>');
}
function refreshCategoryButtons(){
 const filters=$('#productFilters');if(!filters)return;
 const current=filters.querySelector('[aria-pressed="true"]')?.dataset.category||'';
 const names=['',...categoryNames];
 filters.replaceChildren(...names.map(name=>{
   const b=document.createElement('button');b.type='button';b.className='filter-chip';b.dataset.category=name;
   b.setAttribute('aria-pressed',String(name===current||(!names.includes(current)&&name==='')));b.textContent=name||'Todos';return b;
 }));
}
function mapProduct(p){return {id:p.id,name:p.name,category:p.category,details:p.details||'',price:p.price_clp,imagePath:p.image_path,quoteOnly:p.quote_only===true,stock:Number.isInteger(p.stock)?p.stock:null,oem:typeof p.oem==='string'?p.oem.trim().slice(0,60):'',fitStatus:p.fit_status==='incompatible'?'incompatible':null};}
function validProduct(p){return /^[a-z0-9-]{3,50}$/.test(p.id)&&Number.isInteger(p.price_clp)&&p.price_clp>0;}
function validCatalogItem(p){return p.quote_only===true ? /^consulta-[0-9]{4}$/.test(p.id)&&typeof p.name==='string'&&p.price_clp===null : validProduct(p);}
function quoteHref(p){const u=new URL('index.html',location.href);u.searchParams.set('producto',p.id);u.searchParams.set('repuesto',p.name);u.hash='cotizar';return u.href;}
async function catalogRequest(path,body){
 const cfg=catalogConfig();
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(cfg.url||'')||!cfg.publishableKey)throw Error('Catálogo no configurado');
 const res=await fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/'+path,{method:body===undefined?'GET':'POST',headers:{apikey:cfg.publishableKey,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000),cache:'no-store'});
 if(!res.ok)throw Error('Catálogo HTTP '+res.status);return res.json();
}
async function loadEditableCatalog(){
 if(repaintStore){
   catalogRequest('rpc/sm_categories_public_v2',{}).then(cats=>{
     if(!Array.isArray(cats))throw Error('Categorías inválidas');
     categoryNames=cats.filter(c=>typeof c==='string');
     refreshCategoryButtons();
   }).catch(error=>console.warn('Categorías:',error));
 }
 try{
   const ids=Object.keys(cart).filter(id=>/^[a-z0-9-]{3,50}$/.test(id)&&Number.isInteger(cart[id])&&cart[id]>=1&&cart[id]<=20);
   const requested=$('#productsGrid')?new URLSearchParams(location.search).get('producto'):null;
   if(requested&&/^[a-z0-9-]{3,50}$/.test(requested)&&!ids.includes(requested)&&!/^consulta-[0-9]{4}$/.test(requested))ids.push(requested);
   if(requested&&/^consulta-[0-9]{4}$/.test(requested)){const data=await catalogRequest('sm_quote_catalog?select=id,name,category&active=eq.true&id=eq.'+requested);if(Array.isArray(data)&&data[0])linkedQuotes.set(requested,mapProduct({...data[0],details:'Solicita precio, disponibilidad y compatibilidad con tu vehículo.',price_clp:null,quote_only:true}));}
   for(let i=0;i<ids.length;i+=50){
     const data=await catalogRequest('store_products?select=id,name,category,details,price_clp,image_path,active&active=eq.true&id=in.('+ids.slice(i,i+50).join(',')+')');
     if(!Array.isArray(data))throw Error('Catálogo inválido');
     data.filter(validProduct).map(mapProduct).forEach(p=>cartProducts.set(p.id,p));
   }
   const before=Object.keys(cart).length;
   catalogReady=true;normalizeCart();try{localStorage.setItem(SETTINGS.cartKey,JSON.stringify(cart))}catch{}
   if(Object.keys(cart).length<before)toast('Se retiraron productos que ya no están disponibles.');
   renderCart();if(repaintStore)await repaintStore();
 }catch(e){catalogReady=false;renderCart();const count=$('#catalogCount');if(count)count.textContent='No se pudo consultar el catálogo. Recarga la página.';const grid=$('#productsGrid');if(grid)grid.textContent='Catálogo temporalmente no disponible.';console.warn('Catálogo:',e);}
}

const money=value=>new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(value);
const safeLoad=(key,fallback)=>{try{const value=JSON.parse(localStorage.getItem(key));return value??fallback}catch{return fallback}};
const icon=(name,size=22)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.package}</svg>`;
const makeMail=(subject,body)=>{const uri='mailto:'+SETTINGS.contactEmail+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);window.location.href=uri};
let cart=safeLoad(SETTINGS.cartKey,{});
if(!cart||Array.isArray(cart)||typeof cart!=='object')cart={};
let toastTimer;
function toast(message){const node=$('#toast');if(!node)return;node.textContent=message;node.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.classList.remove('show'),3100)}
function normalizeCart(){if(!catalogReady)return;const valid=cartProducts;for(const id of Object.keys(cart)){if(!valid.has(id)||!Number.isInteger(cart[id])||cart[id]<1||cart[id]>20)delete cart[id]}}
function saveCart(){normalizeCart();try{localStorage.setItem(SETTINGS.cartKey,JSON.stringify(cart))}catch{}renderCart()}
function cartLines(){normalizeCart();return [...cartProducts.values()].filter(p=>cart[p.id]).map(p=>({...p,qty:cart[p.id]}))}
function cartSum(){return cartLines().reduce((sum,p)=>sum+p.price*p.qty,0)}
function addToCart(id){if(!catalogReady)return toast('Espera a que carguen los precios actuales.');const p=productList.find(p=>p.id===id)||cartProducts.get(id);if(!p||p.quoteOnly)return;if(!cart[id]&&Object.keys(cart).length>=8)return toast('Puedes comprar hasta 8 productos distintos por pedido.');cartProducts.set(id,p);cart[id]=Math.min(20,(cart[id]||0)+1);saveCart();toast('Agregado: '+p.name);window.SM?.track('add_to_cart',{product_id:id});const b=$('#cartBadge');if(b&&!matchMedia('(prefers-reduced-motion:reduce)').matches){b.classList.remove('sm2-bump');void b.offsetWidth;b.classList.add('sm2-bump')}}
function adjustQty(id,delta){const next=(cart[id]||0)+delta;if(next<=0)delete cart[id];else cart[id]=Math.min(20,next);saveCart()}
function renderCart(){const lines=cartLines(),count=lines.reduce((s,p)=>s+p.qty,0);const countNode=$('#cartBadge');if(countNode){const before=Number(countNode.textContent)||0;countNode.textContent=count;countNode.dataset.count=String(count);countNode.setAttribute('aria-hidden','true');const opener=$('#cartOpen');if(opener)opener.setAttribute('aria-label','Abrir carrito de compras, '+count+(count===1?' producto':' productos'));if(window.__smCartReady&&count>before){countNode.classList.remove('sm3-bump');void countNode.offsetWidth;countNode.classList.add('sm3-bump')}window.__smCartReady=true}const totalNode=$('#cartTotal');if(totalNode)totalNode.textContent=money(cartSum());const root=$('#cartItems');if(!root)return;root.replaceChildren();if(lines.length===0){root.innerHTML=`<div class="empty-cart">${icon('bag',48)}<h3>Tu carrito está vacío</h3><p>Explora la tienda esencial y añade los productos que necesites.</p><a class="button button-primary" href="${'tienda.html'}">Ir a la tienda</a></div>`}for(const p of lines){const row=document.createElement('div');row.className='cart-line sm2-cart-line';const thumb=document.createElement('img');thumb.className='sm2-cart-thumb';thumb.src=photoForProduct(p);thumb.alt='';thumb.width=56;thumb.height=56;thumb.loading='lazy';row.append(thumb);const left=document.createElement('div');const title=document.createElement('strong');title.textContent=p.name;const small=document.createElement('small');small.textContent=money(p.price)+' c/u · catálogo actualizado';const qty=document.createElement('div');qty.className='quantity';const minus=document.createElement('button');minus.type='button';minus.textContent='−';minus.setAttribute('aria-label','Quitar una unidad de '+p.name);minus.addEventListener('click',()=>adjustQty(p.id,-1));const number=document.createElement('span');number.className='qty-no';number.textContent=p.qty;const plus=document.createElement('button');plus.type='button';plus.textContent='+';plus.setAttribute('aria-label','Agregar una unidad de '+p.name);plus.addEventListener('click',()=>adjustQty(p.id,1));qty.append(minus,number,plus);left.append(title,small,qty);const right=document.createElement('div');right.className='line-total';const price=document.createElement('div');price.textContent=money(p.price*p.qty);const remove=document.createElement('button');remove.type='button';remove.className='remove-item';remove.textContent='Eliminar';remove.addEventListener('click',()=>{delete cart[p.id];saveCart()});right.append(price,remove);row.append(left,right);root.append(row)}const v=window.SM?.vehicle.get();if(lines.length&&v&&(v.brand||v.model)){const n=document.createElement('div');n.className='sm2-cart-notice';n.setAttribute('role','note');const t=document.createElement('p');t.textContent='Tienes guardado tu '+window.SM.vehicle.label(v)+'. La compatibilidad de estos productos con tu vehículo aún no está verificada.';const a=document.createElement('a');a.target='_blank';a.rel='noopener noreferrer';a.textContent='Confirmar compatibilidad por WhatsApp';a.href=window.SM.wa.url('Hola Solucar Más. Antes de pagar quiero confirmar la compatibilidad de: '+lines.map(p=>p.name+' ('+p.id+') x'+p.qty).join(', ')+'. Mi vehículo: '+window.SM.vehicle.label(v,true)+'.');n.append(t,a);root.append(n)}const checkout=$('#checkoutStart');if(checkout)checkout.disabled=!catalogReady||!lines.length||lines.length>8}
let focusBeforeCart=null;
function openOverlay(type){if(type!=='cart')return;const backdrop=$('#dialogBackdrop'),panel=$('#cartPanel');focusBeforeCart=document.activeElement;backdrop.classList.add('open');document.body.style.overflow='hidden';panel.inert=false;panel.classList.add('open');panel.setAttribute('aria-hidden','false');$('#cartClose').focus()}
function closeOverlay(){const backdrop=$('#dialogBackdrop'),panel=$('#cartPanel');backdrop.classList.remove('open');panel.classList.remove('open');panel.setAttribute('aria-hidden','true');panel.inert=true;document.body.style.overflow='';$('#cartMain').classList.remove('hidden');if(focusBeforeCart?.isConnected)focusBeforeCart.focus()}
function setupUI(){const cp=$('#cartPanel');if(cp)cp.inert=true;document.querySelectorAll('[data-icon]').forEach(el=>{const name=el.dataset.icon;el.innerHTML=icon(name)});let saved;try{saved=localStorage.getItem(SETTINGS.themeKey)}catch{};setTheme(saved||document.documentElement.dataset.theme||'light');$('#themeToggle').addEventListener('click',()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark',true));$('#cartOpen').addEventListener('click',()=>openOverlay('cart'));$('#accountOpen').addEventListener('click',()=>{window.location.href=$('#accountOpen').dataset.accountUrl||'cuenta.html'});$('#cartClose').addEventListener('click',closeOverlay);$('#dialogBackdrop').addEventListener('click',closeOverlay);document.addEventListener('keydown',e=>{if(e.key==='Escape')closeOverlay()});$('#checkoutStart').addEventListener('click',()=>{if(catalogReady&&cartLines().length&&cartLines().length<=8){window.SM?.track('checkout_start',{items:cartLines().length});window.location.assign('pago.html')}});$('#backTop').addEventListener('click',()=>window.scrollTo({top:0,behavior:'smooth'}));const progress=()=>{const max=document.documentElement.scrollHeight-innerHeight;$('#scrollMeter').style.width=(max>0?scrollY/max*100:0)+'%';$('#backTop').classList.toggle('show',scrollY>450)};addEventListener('scroll',progress,{passive:true});progress();$('#year').textContent=new Date().getFullYear();renderCart()}
function setTheme(mode,persist=false){document.documentElement.dataset.theme=mode==='dark'?'dark':'light';const b=$('#themeToggle');if(b){b.innerHTML=icon(mode==='dark'?'sun':'moon');b.setAttribute('aria-label',mode==='dark'?'Activar modo claro':'Activar modo oscuro')}if(persist){try{localStorage.setItem(SETTINGS.themeKey,mode)}catch{}}}
function setupReveals(){const nodes=[...document.querySelectorAll('.reveal')];if(matchMedia('(prefers-reduced-motion:reduce)').matches||!('IntersectionObserver'in window)){nodes.forEach(node=>node.classList.add('in-view'));return}const obs=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){entry.target.classList.add('in-view');obs.unobserve(entry.target)}}},{rootMargin:'0px 0px -7% 0px',threshold:.08});nodes.forEach(node=>obs.observe(node))}

const COMMUNE_FALLBACK=["Antofagasta","Arica","Buin","Calama","Cerrillos","Cerro Navia","Chillán","Colina","Concón","Concepción","Coquimbo","Copiapó","Curicó","El Bosque","Estación Central","Hualpén","Huechuraba","Iquique","La Cisterna","La Florida","La Granja","La Pintana","La Reina","Las Condes","Linares","Lo Barnechea","Lo Espejo","Lo Prado","Los Ángeles","Maipú","Melipilla","Ñuñoa","Osorno","Ovalle","Peñalolén","Providencia","Puente Alto","Pudahuel","Punta Arenas","Quilicura","Quillota","Quilpué","Quinta Normal","Rancagua","Recoleta","Renca","San Antonio","San Bernardo","San Felipe","San Joaquín","San Miguel","San Pedro de la Paz","San Ramón","Santiago","Talca","Talcahuano","Temuco","Valdivia","Valparaíso","Viña del Mar","Villa Alemana","Vitacura"];
function titleCase(value){return String(value||'').trim().toLocaleLowerCase('es-CL').replace(/(^|[\s-])([a-záéíóúñ])/g,(m,a,b)=>a+b.toLocaleUpperCase('es-CL'));}
async function setupQuoteHelpers(){
 const town=$('#quoteTown');const datalist=$('#comunasChile');if(town&&datalist){
  let names=[];
  const endpoints=['https://apis.modernizacion.cl/dpa/comunas','https://apis.digital.gob.cl/dpa/comunas'];
  for(const endpoint of endpoints){
   try{
    const response=await fetch(endpoint,{headers:{Accept:'application/json'}});
    if(!response.ok)continue;
    const payload=await response.json();
    const raw=Array.isArray(payload)?payload:payload&&Array.isArray(payload.data)?payload.data:[];
    names=raw.map(item=>titleCase(item?.nombre||item?.Nombre||item?.name||'')).filter(Boolean);
    if(names.length)break;
   }catch(err){}
  }
  if(!names.length)names=[...COMMUNE_FALLBACK];
  const unique=[...new Set(names)].sort((a,b)=>a.localeCompare(b,'es-CL'));
  datalist.replaceChildren(...unique.map(name=>{const option=document.createElement('option');option.value=name;return option}));
 }
}
function normalizePhoneForQuote(raw,countryCode){
 const code=String(countryCode||'+56').trim();
 let value=String(raw||'').trim();
 if(!value)return '';
 const digitsCode=code.replace(/\D/g,'');
 let digits=value.replace(/\D/g,'');
 if(digitsCode&&digits.startsWith(digitsCode)&&digits.length>digitsCode.length+6)digits=digits.slice(digitsCode.length);
 if(code==='+56'&&digits.startsWith('09'))digits=digits.slice(1);
 // Celular chileno (9 dígitos): «+56 9 1234 5678», legible en el correo interno. Resto: grupos de 4.
 const readable=code==='+56'&&/^9\d{8}$/.test(digits)?digits.replace(/^(\d)(\d{4})(\d{4})$/,'$1 $2 $3'):digits?digits.replace(/(\d{1,4})(?=\d)/g,'$1 ').trim():value.replace(/\s+/g,' ').trim();
 return (code+' '+readable).replace(/\s+/g,' ').trim();
}
/* Cotización por patente: formato chileno, consulta opcional de datos técnicos,
   confirmación/corrección manual y protección contra envíos duplicados. */
// Los datos del vehículo (consulta o manuales) quedan atados a la patente que los originó.
// Cambiar la patente los descarta y cualquier consulta en curso se invalida (req).
const quoteVehicle={plate:'',confirmed:null,lookup:null,req:0,ctrl:null};
function quotePlateNorm(v){let p=String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(/^[A-Z]{3}[0-9]{2}$/.test(p))p=p.slice(0,3)+'0'+p.slice(3);return p}
function resetQuoteVehicle(){quoteVehicle.req++;try{quoteVehicle.ctrl?.abort()}catch{}quoteVehicle.ctrl=null;quoteVehicle.confirmed=null;quoteVehicle.lookup=null;quoteVehicle.plate='';const b=$('#vehicleResult');if(b){b.hidden=true;b.replaceChildren()}}
function enhanceQuoteForm(){
 const form=$('#quoteForm'),plate=$('#quotePlate');if(!form||!plate)return;
 const SM=window.SM,fb=$('#plateFeedback'),btn=$('#plateLookup'),box=$('#vehicleResult');
 const params=new URLSearchParams(location.search);
 const desc=$('#quoteDescription');
 if(desc&&!desc.value&&params.get('repuesto')&&!params.get('producto'))desc.value='Busco: '+params.get('repuesto').slice(0,160)+'. ';
 const v=SM?.vehicle.get();
 if(v?.plate&&!plate.value)plate.value=v.plate;
 if(params.get('patente')&&!plate.value)plate.value=params.get('patente').slice(0,10);
 let started=false;form.addEventListener('input',()=>{if(!started){started=true;SM?.track('quote_start',{})}},{once:false});
 function feedback(){
  const raw=plate.value;const norm=SM?SM.plate.normalize(raw):raw.toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(!fb)return norm;
  if(!norm){fb.textContent='';fb.className='sm2-plate-fb';return norm}
  const kind=SM?.plate.kind(norm);
  if(norm.length<5){fb.textContent='Sigue escribiendo: la patente tiene 6 caracteres.';fb.className='sm2-plate-fb'}
  else if(kind==='antigua'||kind==='nueva'||kind==='moto'){fb.textContent='✓ Patente '+SM.plate.pretty(norm);fb.className='sm2-plate-fb ok'}
  else if(kind==='otra'){fb.textContent='Formato poco habitual. Revisa que esté bien escrita (ej.: BBBB12 o AB1234).';fb.className='sm2-plate-fb warn'}
  else{fb.textContent='Usa letras y números, sin espacios. Ej.: BBBB12 o AB1234.';fb.className='sm2-plate-fb warn'}
  return norm;
 }
 plate.addEventListener('input',()=>{const pos=plate.selectionStart,before=plate.value.length;plate.value=plate.value.toUpperCase().replace(/[\s.\-·•_]/g,'');const d=before-plate.value.length;try{plate.setSelectionRange(Math.max(0,pos-d),Math.max(0,pos-d))}catch{}
  if((quoteVehicle.plate||quoteVehicle.ctrl)&&quoteVehicle.plate!==quotePlateNorm(plate.value))resetQuoteVehicle();
  feedback()});
 plate.addEventListener('blur',()=>{const n=feedback();if(n&&/^[A-Z0-9]{6}$/.test(n))plate.value=n});
 feedback();
 if(!box)return;
 /* La patente es el único dato necesario: el vehículo se identifica AUTOMÁTICAMENTE al escribirla
    (vehiculo-patente → AutoRiesgo). Marca/modelo/año solo se piden como corrección opcional si la
    consulta no encuentra datos o vienen incompletos. Si la función opcional no está desplegada,
    enviar-cotizacion identifica el vehículo en el servidor al recibir la solicitud. */
 const cache=new Map();let debounce=null,serviceDown=false;
 const validPlate=p=>/^[A-Z0-9]{6}$/.test(p)&&(!SM||['antigua','nueva','moto'].includes(SM.plate.kind(p)));
 const SERVER_NOTE='Con tu patente identificaremos el vehículo al recibir tu solicitud. No necesitas escribir marca ni modelo.';
 function schedule(delay){clearTimeout(debounce);const p=quotePlateNorm(plate.value);if(!validPlate(p))return;if(quoteVehicle.plate===p&&(quoteVehicle.ctrl||!box.hidden))return;debounce=setTimeout(()=>lookup(p),delay)}
 plate.addEventListener('input',()=>schedule(600));
 plate.addEventListener('blur',()=>schedule(0));
 if(btn){btn.hidden=true;btn.addEventListener('click',()=>{const p=quotePlateNorm(plate.value);cache.delete(p);quoteVehicle.plate='';schedule(0)})}
 const msg=(text,cls='sm2-help')=>Object.assign(document.createElement('p'),{className:cls,textContent:text});
 const link=(text,fn)=>{const b=document.createElement('button');b.type='button';b.className='sm2-link';b.textContent=text;b.onclick=fn;return b};
 async function lookup(p){
  if(p!==quotePlateNorm(plate.value))return;
  resetQuoteVehicle();quoteVehicle.plate=p;box.hidden=false;if(btn)btn.hidden=true;
  if(serviceDown){box.replaceChildren(msg(SERVER_NOTE));return}
  if(cache.has(p))return render(p,cache.get(p));
  const my=quoteVehicle.req,ctrl=new AbortController();quoteVehicle.ctrl=ctrl;
  const tmo=setTimeout(()=>ctrl.abort(new DOMException('timeout','TimeoutError')),12000);
  const current=()=>my===quoteVehicle.req&&quotePlateNorm(plate.value)===p;
  box.setAttribute('aria-busy','true');box.replaceChildren(msg('Identificando tu vehículo con la patente…'));
  const cfg=window.SOLUCAR_AUTH_CONFIG||{};let res;
  try{
   if(!cfg.url||!cfg.publishableKey)res={down:true};
   else{
    const r=await fetch(cfg.url.replace(/\/$/,'')+'/functions/v1/vehiculo-patente',{method:'POST',headers:{'Content-Type':'application/json',apikey:cfg.publishableKey},body:JSON.stringify({patente:p}),signal:ctrl.signal});
    const d=await r.json().catch(()=>({}));
    if(!current())return; // respuesta tardía de otra patente: se descarta
    if(r.ok&&d.ok&&d.vehiculo)res={vehiculo:d.vehiculo};
    else if(r.status===404&&!d.error)res={down:true}; // la función opcional no está desplegada
    else if(r.status===404)res={notFound:true};
    else res={temporary:true};
   }
  }catch(e){if(!current())return;res={temporary:true}}
  finally{clearTimeout(tmo);if(quoteVehicle.ctrl===ctrl)quoteVehicle.ctrl=null;box.removeAttribute('aria-busy')}
  if(res.down)serviceDown=true;
  if(res.vehiculo||res.notFound)cache.set(p,res);
  SM?.track('plate_lookup',{found:!!res.vehiculo});
  render(p,res);
 }
 function render(p,res){
  if(res.vehiculo){
   const v=res.vehiculo;quoteVehicle.lookup={...v,plate:p};quoteVehicle.confirmed={...v,plate:p,origen:'identificado automáticamente por patente'};
   showVehicle(v,'lookup',p);return;
  }
  box.replaceChildren();
  if(res.notFound){box.append(msg('No encontramos datos automáticos para esta patente. Puedes enviar tu solicitud igual: revisaremos el vehículo con la patente.'),link('Agregar marca y modelo (opcional)',()=>box.replaceChildren(manualForm({},p))));return}
  box.append(msg(SERVER_NOTE));
  if(res.temporary&&btn)btn.hidden=false;
 }
 function row(k,v){const d=document.createElement('div');const dt=document.createElement('dt');dt.textContent=k;const dd=document.createElement('dd');dd.textContent=v;d.append(dt,dd);return d}
 function showVehicle(d,origin,forPlate){
  box.replaceChildren();
  const h=msg(origin==='lookup'?'✓ Vehículo identificado con tu patente':'✓ Datos del vehículo indicados por ti','sm2-veh-found');
  const dl=document.createElement('dl');dl.className='sm2-veh-dl';
  for(const [k,label] of [['marca','Marca'],['modelo','Modelo'],['anio','Año'],['version','Versión'],['motor','Motor'],['combustible','Combustible'],['tipo','Tipo']])if(d[k])dl.append(row(label,String(d[k])));
  const incomplete=!d.marca||!d.modelo||!d.anio;
  const fix=link(origin==='lookup'?(incomplete?'Completar datos (opcional)':'¿No es tu vehículo? Corregir'):'Editar',()=>box.replaceChildren(manualForm(d,forPlate)));
  const note=Object.assign(document.createElement('small'),{className:'sm2-help',textContent:'Datos de referencia: no confirman la compatibilidad de un repuesto. Nunca mostramos datos del propietario.'});
  box.append(h,dl,fix,note);
 }
 function manualForm(d,forPlate){
  const wrap=document.createElement('div');wrap.className='sm2-grid2 sm2-manual-veh';
  const f=(id,label,val,attrs={})=>{const l=document.createElement('label');l.className='sm2-field';const s=document.createElement('span');s.textContent=label;const i=document.createElement('input');i.id=id;i.value=val||'';for(const [k,v] of Object.entries(attrs))i.setAttribute(k,v);l.append(s,i);return l};
  wrap.append(f('qvBrand','Marca',d.marca,{maxlength:60}),f('qvModel','Modelo',d.modelo,{maxlength:60}),f('qvYear','Año',d.anio,{type:'number',min:1950,max:new Date().getFullYear()+1}),f('qvEngine','Motor / versión (opcional)',d.motor||d.version,{maxlength:60}));
  const ok=document.createElement('button');ok.type='button';ok.className='button button-outline';ok.textContent='Usar estos datos';
  ok.onclick=()=>{const val=id=>wrap.querySelector(id).value.trim();const data={marca:val('#qvBrand'),modelo:val('#qvModel'),anio:val('#qvYear'),motor:val('#qvEngine')};if(!data.marca&&!data.modelo){wrap.querySelector('#qvBrand').focus();return}const cur=quotePlateNorm(plate.value);if(forPlate&&forPlate!==cur){resetQuoteVehicle();return}if(!/^[A-Z0-9]{6}$/.test(cur)){plate.focus();fb&&(fb.textContent='Escribe primero la patente: los datos del vehículo se asocian a ella.',fb.className='sm2-plate-fb warn');return}quoteVehicle.plate=cur;quoteVehicle.confirmed={...data,plate:cur,origen:'indicado por el cliente'};showVehicle(data,'manual',cur)};
  const c=document.createElement('div');c.className='sm2-actions';c.append(ok);const outer=document.createElement('div');outer.append(wrap,c);return outer;
 }
 schedule(0); // patente precargada (vehículo guardado, portada o enlace)
}
function quoteVehicleData(forPlate){const d=quoteVehicle.confirmed;return d&&d.plate&&d.plate===forPlate?d:null}
function quoteVehicleText(forPlate){
 const d=quoteVehicleData(forPlate);if(!d)return '';
 const parts=[['Marca',d.marca],['Modelo',d.modelo],['Año',d.anio],['Versión',d.version],['Motor',d.motor]].filter(([,v])=>v).map(([k,v])=>k+': '+String(v).slice(0,60));
 return parts.length?'\n\n[Vehículo '+d.origen+'] '+parts.join(' · '):'';
}
// MANTENER EN false. Revisado contra el código desplegado de enviar-cotizacion (recuperado el
// 06-12-2026, supabase/functions/enviar-cotizacion/index.ts): la función solo lee nombre, correo,
// telefono, patente, comuna y necesidad; un campo «vehiculo» no da error pero se IGNORA y no llega
// al correo. Por eso la ficha viaja al final de «necesidad» (con espacio reservado). Además, la
// función consulta AutoRiesgo por su cuenta y agrega Marca/Modelo/Año/Tipo/VIN al correo interno.
const QUOTE_VEHICLE_FIELD=false;
function quoteFingerprint(payload){
 // Síncrono a propósito: abrir la pestaña de confirmación debe ocurrir dentro del gesto del usuario.
 const txt=[payload.patente,payload.correo.toLowerCase(),payload.necesidad.trim().toLowerCase()].join('|');
 let h=5381;for(let i=0;i<txt.length;i++)h=((h<<5)+h+txt.charCodeAt(i))|0;return (h>>>0).toString(36)+':'+txt.length;
}
function setupMailForms(){
 enhanceQuoteForm();
 const chosen=new URLSearchParams(location.search).get('producto');
 const description=document.querySelector('#quoteDescription');if(description && chosen && /^[a-z0-9-]{3,50}$/.test(chosen) && !description.value){const name=new URLSearchParams(location.search).get('repuesto');description.value='Quisiera cotizar '+(name?name.slice(0,160)+' (referencia '+chosen+')':'el repuesto código '+chosen)+' y confirmar compatibilidad y disponibilidad.';}
 const quote=$('#quoteForm');
 quote?.addEventListener('input', e=>{
   if(e.target.matches('#quotePlate,#quoteEmail'))e.target.setCustomValidity('');
 });
if(quote)queueMicrotask(()=>{const b=quote.querySelector('[data-sm-js-enable]');if(b)b.disabled=false});
if(quote)quote.addEventListener('submit',async e=>{
 e.preventDefault();
 const status=$('#quoteStatus'), submit=quote.querySelector('button[type="submit"]');
 const cfg=window.SOLUCAR_AUTH_CONFIG||{};
 status.classList.remove('is-success','is-error');
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(cfg.url||'')||!cfg.publishableKey){status.textContent='La cotización en línea no está disponible. Escríbenos a contacto@solucarmas.cl.';status.classList.add('is-error');return;}
 const d=new FormData(quote);
 const phoneField=$('#quotePhone');
 const phoneCountry=$('#quotePhoneCountry');
 const fields=['nombre','correo','telefono','patente','comuna','necesidad'];
 const payload=Object.fromEntries(fields.map(k=>[k,String(d.get(k)||'').trim()]));
 payload.telefono=normalizePhoneForQuote(phoneField?phoneField.value:payload.telefono,phoneCountry?phoneCountry.value:'+56');
 if(phoneField)phoneField.value=payload.telefono;
 payload.comuna=titleCase(payload.comuna);
 payload.website=String(d.get('website')||'');
 payload.patente=payload.patente.toUpperCase().replace(/[^A-Z0-9]/g,'');if(/^[A-Z]{3}[0-9]{2}$/.test(payload.patente))payload.patente=payload.patente.slice(0,3)+'0'+payload.patente.slice(3);
 const plateValid=/^[A-Z0-9]{6}$/.test(payload.patente);
 const emailValid=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.correo);
 if(!plateValid||!emailValid){
   const field=quote.querySelector(plateValid?'#quoteEmail':'#quotePlate');
   const message=plateValid?'Revisa el correo electrónico.':'Escribe una patente chilena válida, como ABCD12 o AB1234.';
   field.setCustomValidity(message);
   field.reportValidity();
   status.textContent=message;
   status.classList.add('is-error');
   return;
 }
 // Protección contra envíos duplicados (mismo contenido en los últimos 10 minutos).
 const fp=quoteFingerprint(payload);
 // La ficha del vehículo nunca se trunca: se reserva su espacio dentro del límite de 2.000 caracteres
 // y, si el servicio lo admite (QUOTE_VEHICLE_FIELD), también se envía como campo separado.
 const vData=quoteVehicleData(payload.patente),vText=quoteVehicleText(payload.patente);
 if(vText){const room=2000-vText.length;payload.necesidad=(payload.necesidad.length>room?payload.necesidad.slice(0,room-1)+'…':payload.necesidad)+vText}
 if(QUOTE_VEHICLE_FIELD&&vData)payload.vehiculo={marca:vData.marca||'',modelo:vData.modelo||'',anio:String(vData.anio||''),version:vData.version||'',motor:vData.motor||'',origen:vData.origen,patente:vData.plate};let lastSent=null;try{lastSent=JSON.parse(sessionStorage.getItem('solucar-cotizacion-ultima')||'null')}catch{}
 if(lastSent&&lastSent.fp===fp&&Date.now()-lastSent.at<600000&&quote.dataset.confirmRepeat!==fp){
   quote.dataset.confirmRepeat=fp;status.classList.add('is-error');
   status.textContent='Ya enviaste esta misma solicitud hace '+Math.max(1,Math.round((Date.now()-lastSent.at)/60000))+' min. Si de verdad quieres repetirla, presiona «Enviar solicitud» otra vez.';return;
 }
 delete quote.dataset.confirmRepeat;
 // Abrir la pestaña desde el gesto del usuario evita bloqueos de ventanas emergentes.
 // La pestaña solo mostrará la confirmación tras una respuesta exitosa de Supabase.
 const confirmationUrl=new URL('cotizacion-recibida.html',location.href);
 let confirmationTab=null;
 try{confirmationTab=window.open(confirmationUrl.href,'_blank');}catch{}
 submit.disabled=true;status.textContent='Enviando tu solicitud…';
 let timer;
 try{
   const controller=new AbortController();timer=setTimeout(()=>controller.abort(),23000);
   const url=cfg.url.replace(/\/$/,'')+'/functions/v1/enviar-cotizacion';
   const response=await fetch(url,{
     method:'POST',mode:'cors',headers:{'Content-Type':'application/json','apikey':cfg.publishableKey},
     body:JSON.stringify(payload),signal:controller.signal
   });
   const result=await response.json().catch(()=>({}));
   if(!response.ok||result.ok!==true){
     const defaultMsg='El servicio de cotizaciones no pudo recibir tu solicitud.';
     throw new Error(typeof result.error==='string'?result.error:defaultMsg);
   }
   // Solo se genera un comprobante visual si el backend confirmó la recepción.
   const receipt={reference:String(result.reference||'').slice(0,60),createdAt:Date.now()};
   try{sessionStorage.setItem('solucar-cotizacion-ultima',JSON.stringify({fp,at:Date.now()}))}catch{}
   window.SM?.track('quote_submitted',{with_vehicle:!!vData});
   if($('#quoteSaveVehicle')?.checked&&window.SM){const c=vData||{};window.SM.vehicle.set({plate:payload.patente,brand:c.marca||window.SM.vehicle.get()?.brand||'',model:c.modelo||window.SM.vehicle.get()?.model||'',year:/^\d{4}$/.test(String(c.anio))?c.anio:window.SM.vehicle.get()?.year||null,engine:c.motor||''})}
   const receiptKey='solucar-cotizacion-recibida-v20';
   let opened=false;
   if(confirmationTab && !confirmationTab.closed){
     try{
       confirmationTab.sessionStorage.setItem(receiptKey,JSON.stringify(receipt));
       confirmationTab.location.replace(confirmationUrl.href+'#recibida');
       confirmationTab.focus();
       opened=true;
     }catch(error){console.warn('No se pudo actualizar la pestaña de confirmación:',error);}
   }
   status.classList.add('is-success');
   status.textContent='¡Tu cotización ha sido recibida! '+(opened?'Se abrió la pestaña de confirmación.':'Tu navegador bloqueó la nueva pestaña; puedes abrir la confirmación aquí mismo.');
   quote.reset();resetQuoteVehicle();
   if(!opened){
     try{
       sessionStorage.setItem(receiptKey,JSON.stringify(receipt));
       location.assign(confirmationUrl.href+'#recibida');
     }catch(error){
       status.textContent='¡Tu cotización ha sido recibida! Número de solicitud: '+(receipt.reference||'confirmado')+'. No se pudo abrir la pantalla independiente.';
     }
   }
 }catch(err){
   // Ante un error no mostrar jamás la pantalla de cotización recibida.
   if(confirmationTab && !confirmationTab.closed){try{confirmationTab.close()}catch{}}
   status.classList.add('is-error');
   const msg=err.name==='AbortError'?'La conexión tardó demasiado. Antes de volver a enviar, consulta si recibimos tu solicitud.':err instanceof TypeError?'No pudimos conectarnos al servicio de cotizaciones.':'No se pudo enviar: '+(err.message||'Error desconocido');
   status.textContent=msg+' No hemos confirmado el envío. Puedes comunicarte con contacto@solucarmas.cl.';
 }finally{clearTimeout(timer);submit.disabled=false;}
});
const contact=$('#contactForm');if(contact)contact.addEventListener('submit',e=>{e.preventDefault();const d=new FormData(contact);$('#contactStatus').textContent='Se abrirá tu correo: debes confirmar el envío.';makeMail('SOLUCAR MÁS - '+d.get('motivo'),`Nombre: ${d.get('nombre')}\nCorreo: ${d.get('correo')}\nMotivo: ${d.get('motivo')}\n\n${d.get('mensaje')}`)});
}
/* Criterios de compatibilidad: el año se valida ANTES de consultar. Solo los criterios válidos
   viajan a sm_catalog_fitment_v3 y solo esos aparecen en la etiqueta «Compatible según ficha».
   Un año fuera de rango se informa como «no verificado» y nunca se presenta como compatible. */
const FIT_YEAR_MIN=1950,FIT_YEAR_MAX=new Date().getFullYear()+1;
function fitYearState(raw){raw=String(raw||'').trim();if(!raw)return {raw:'',value:null,valid:true};const n=Number(raw);const ok=/^\d{4}$/.test(raw)&&n>=FIT_YEAR_MIN&&n<=FIT_YEAR_MAX;return {raw,value:ok?n:null,valid:ok}}
function fitCriteria(){
 const v=id=>String($(id)?.value||'').trim();const y=fitYearState(v('#fitYear'));
 return {brand:v('#fitBrand'),model:v('#fitModel'),year:y.value,engine:v('#fitEngine'),yearRaw:y.raw,yearInvalid:!y.valid};
}
function fitmentActive(){const c=fitCriteria();return !!(c.brand||c.model||c.year||c.engine||c.yearRaw)}
/* Etiqueta con los criterios efectivamente consultados (sin el año inválido). */
function fitmentLabel(c=fitCriteria()){return [c.brand,c.model,c.year?String(c.year):'',c.engine?'motor '+c.engine:''].filter(Boolean).join(' ')}
function fitmentUnverified(c=fitCriteria()){return c.yearInvalid?'Año «'+c.yearRaw.slice(0,8)+'» fuera de rango ('+FIT_YEAR_MIN+'–'+FIT_YEAR_MAX+'): no se verificó el año.':''}
function fitYearFeedback(){
 const el=$('#fitYear');if(!el)return;const c=fitCriteria();
 el.setCustomValidity(c.yearInvalid?'Ingresa un año entre '+FIT_YEAR_MIN+' y '+FIT_YEAR_MAX+'.':'');el.setAttribute('aria-invalid',c.yearInvalid?'true':'false');
 let m=$('#fitYearError');if(!m&&c.yearInvalid){m=document.createElement('small');m.id='fitYearError';m.className='sm2-field-error';m.setAttribute('role','alert');el.insertAdjacentElement('afterend',m);el.setAttribute('aria-describedby','fitYearError')}
 if(m){m.textContent=c.yearInvalid?'Año fuera de rango: no se usará para verificar compatibilidad.':'';m.hidden=!c.yearInvalid}
}
/* Estado de compatibilidad (V3.0 fase 2). Cuatro estados, nunca deducidos por parecido de nombres:
   - verificada: el producto salió del filtro de fichas de compatibilidad (sm_catalog_fitment_v3) con
     marca, modelo, año válido y motor indicados;
   - parcial: salió del filtro, pero falta confirmar alguno de esos datos (p. ej. el motor);
   - desconocida: no hay ficha para los datos del cliente;
   - incompatible: SOLO si el servidor lo informa explícitamente (fit_status = 'incompatible').
   Coincidir solo en la marca (o en marca y modelo) jamás se presenta como compatible. */
function fitMissing(c){const m=[];if(!c.model)m.push('modelo');if(!c.year)m.push(c.yearInvalid?'un año válido':'año');if(!c.engine)m.push('motor');return m}
const joinEs=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' y '+a[a.length-1];
function compatState(p){
 if(p.quoteOnly)return null;
 if(p.fitStatus==='incompatible')return {kind:'bad',level:'incompatible',text:'No compatible'+(p.fitDeclared?' con '+p.fitDeclared:''),hint:'Según la ficha técnica registrada por Solucar Más, este repuesto no corresponde a los datos indicados. Te ayudamos a encontrar la alternativa correcta.'};
 if(p.fitDeclared){
  const miss=p.fitMissing||[];
  if(!miss.length)return {kind:'ok',level:'verificada',text:'Compatible según ficha: '+p.fitDeclared,hint:'Compatibilidad registrada por Solucar Más para la marca, el modelo, el año y el motor indicados. Si tienes el código OEM de tu pieza, compáralo antes de comprar.'};
  return {kind:'warn',level:'parcial',text:'Coincidencia parcial: '+p.fitDeclared+(p.fitUnverified?' (año sin verificar)':''),hint:(p.fitUnverified?p.fitUnverified+' ':'')+'Coincide con los datos indicados, pero falta confirmar '+joinEs(miss)+'. Consúltanos antes de comprar.'};
 }
 const v=window.SM?.vehicle.get();
 if(v&&(v.brand||v.model))return {kind:'unknown',level:'desconocida',text:'Compatibilidad desconocida',hint:'Aún no tenemos una ficha que confirme este producto para tu '+window.SM.vehicle.label(v)+'. Consúltanos y lo revisamos.'};
 return {kind:'neutral',level:'desconocida',text:'Compatibilidad por confirmar',hint:'Agrega tu vehículo o consúltanos antes de comprar.'};
}
function availabilityText(p){
 if(p.quoteOnly)return {kind:'neutral',text:'Disponibilidad a confirmar'};
 if(Number.isInteger(p.stock)){if(p.stock<=0)return {kind:'bad',text:'Sin stock'};if(p.stock<=3)return {kind:'warn',text:'Últimas '+p.stock+' unidades'};return {kind:'ok',text:'Disponible'};}
 return null; // sin dato de stock publicado: no se inventa disponibilidad
}
function compatMessage(p){
 const v=window.SM?.vehicle.get();
 const lines=['Hola Solucar Más. Quiero confirmar la compatibilidad de este producto:',p.name+' (código de catálogo '+p.id+(p.oem?', OEM '+p.oem:'')+').'];
 if(v)lines.push('Mi vehículo: '+window.SM.vehicle.label(v,true)+'.');else lines.push('Te indico los datos de mi vehículo:');
 return lines.join(' ');
}
function setupStore(){
 const grid=$('#productsGrid');if(!grid)return;
 const params=new URLSearchParams(location.search);
 let category=params.get('categoria')||'',requestedProduct=params.get('producto'),linkOpened=false,page=0,requestNo=0,debounce,usedQuery='',rawItems=[];
 const prev=$('#catalogPrev'),next=$('#catalogNext'),pageLabel=$('#catalogPage');
 const search=$('#storeSearch'),dialog=$('#productDetail'),sortSel=$('#sortSelect'),notice=$('#searchNotice');
 if(params.get('q'))search.value=params.get('q').slice(0,100);
 const pById=id=>productList.find(p=>p.id===id)||cartProducts.get(id)||linkedQuotes.get(id);
 const SM=window.SM;
 let packageRequest;
 async function showPackage(p){
  const box=$('#productPackage');if(!box)return;
  packageRequest?.abort();
  box.hidden=true;box.replaceChildren();
  const cfg=catalogConfig();
  if(p.quoteOnly||!cfg.url||!cfg.publishableKey)return;
  const ctl=packageRequest=new AbortController();
  const timer=setTimeout(()=>ctl.abort(),6000);
  try{
    const response=await fetch(cfg.url.replace(/\/$/,'')+'/functions/v1/webpay?accion=embalaje&producto='+encodeURIComponent(p.id),
      {headers:{apikey:cfg.publishableKey},signal:ctl.signal,cache:'no-store'});
    if(!response.ok)return;
    const d=await response.json();
    if(ctl.signal.aborted||!d.ok)return;
    const number=n=>Number(n).toLocaleString('es-CL',{maximumFractionDigits:3});
    const title=document.createElement('strong'),info=document.createElement('div'),caption=document.createElement('small');
    title.textContent=d.verified?'Medidas verificadas del paquete':'Medidas referenciales del paquete';
    info.textContent=[d.length,d.width,d.height].map(number).join(' × ')+' cm · '+number(d.kg)+' kg';
    info.style.cssText='font-size:1.1rem;font-weight:750;margin:6px 0';
    caption.textContent='Largo × ancho × alto'+(d.size?' · Blue Express talla '+d.size:'');
    box.append(title,info,caption);box.hidden=false;
  }catch{ /* La ficha se puede abrir aunque no haya medidas. */ }
  finally{clearTimeout(timer);}
 }
 function showDetails(id){
  const p=pById(id);if(!p||!dialog)return;
  SM?.track('product_view',{product_id:p.id,category:p.category});
  SM?.wa.setContext('Consulta por el producto '+p.name+' (código '+p.id+').');
  showPackage(p);
  $('#productDetailCategory').textContent=p.category;
  $('#productDetailTitle').textContent=p.name;
  $('#productDetailCode').textContent='Código de catálogo (SKU): '+p.id+(p.oem?' · OEM: '+p.oem:' · No equivale a código OEM');
  $('#productDetailDescription').textContent=p.details||'Este producto aún no tiene una descripción detallada. Consúltanos sus características antes de comprar.';
  $('#productDetailPrice').textContent=p.quoteOnly?'Precio a consultar':money(p.price);
  const photo=$('#productDetailPhoto');photo.classList.remove('sm2-zoom');photo.src=photoForProduct(p);photo.alt='Imagen de '+p.name;photo.title='Toca para ampliar';photo.onclick=()=>photo.classList.toggle('sm2-zoom');
  const st=compatState(p),av=availabilityText(p),box=$('#productDetailStatus');
  if(box){box.replaceChildren();if(av)box.append(badge(av));if(st){box.append(badge(st));const h=document.createElement('small');h.textContent=st.hint;box.append(h)}}
  $('#productDetailQuote').href=quoteHref(p);$('#productDetailQuote').textContent=p.quoteOnly?'Solicitar cotización':'Cotizar con mi patente';
  const add=$('#productDetailAdd');add.disabled=!catalogReady||av?.kind==='bad';add.textContent=p.quoteOnly?'Solicitar cotización':av?.kind==='bad'?'Sin stock':'Agregar al carrito';add.onclick=()=>{if(p.quoteOnly){location.href=quoteHref(p);return;}addToCart(p.id);dialog.close()};
  const compat=$('#productDetailCompat');if(compat){compat.hidden=!!p.quoteOnly;compat.onclick=()=>{SM?.track('compatibility_request',{product_id:p.id});window.open(SM?SM.wa.url(compatMessage(p)):'https://wa.me/56922524480','_blank','noopener,noreferrer')}}
  const waBtn=$('#productDetailWhatsapp');if(waBtn)waBtn.href=SM?SM.wa.url(SM.wa.message('Consulta por '+p.name+' (código '+p.id+').')):'https://wa.me/56922524480';
  const fav=$('#productDetailFav');if(fav&&SM){const paint=()=>{const on=SM.favs.has(p.id);fav.setAttribute('aria-pressed',String(on));fav.textContent=on?'♥ Guardado en favoritos':'♡ Guardar en favoritos'};paint();fav.onclick=()=>{SM.favs.toggle(p);paint();drawFavCount()}}
  $('#productDetailShare').onclick=async()=>{
   const url=new URL('tienda.html',location.href);url.searchParams.set('producto',p.id);url.hash='catalogo';
   try{if(navigator.share){await navigator.share({title:p.name+' | Solucar Más',url:url.href});return}await navigator.clipboard.writeText(url.href);toast('Enlace del producto copiado')}
   catch(e){if(e?.name!=='AbortError')window.prompt('Copia el enlace del producto:',url.href)}
  };
  history.replaceState(null,'',(()=>{const u=new URL(location.href);u.searchParams.set('producto',p.id);return u.pathname+u.search+u.hash})());
  // Datos estructurados del producto abierto (precio y disponibilidad solo si son reales).
  if(!p.quoteOnly){let ld=document.getElementById('smProductLd');if(!ld){ld=document.createElement('script');ld.type='application/ld+json';ld.id='smProductLd';document.head.append(ld)}
   const offer={'@type':'Offer',priceCurrency:'CLP',price:p.price,url:'https://solucarmas.cl/tienda.html?producto='+encodeURIComponent(p.id)};if(Number.isInteger(p.stock))offer.availability=p.stock>0?'https://schema.org/InStock':'https://schema.org/OutOfStock';
   ld.textContent=JSON.stringify({'@context':'https://schema.org','@type':'Product',name:p.name,sku:p.id,category:p.category,description:p.details||undefined,image:new URL(photoForProduct(p),location.href).href.startsWith('data:')?undefined:new URL(photoForProduct(p),location.href).href,mpn:p.oem||undefined,offers:offer});
   document.title=p.name+' | Solucar Más';}
  if(!dialog.open)dialog.showModal();
 }
 const baseTitle=document.title;dialog?.addEventListener('close',()=>{SM?.wa.setContext('');document.title=baseTitle;document.getElementById('smProductLd')?.remove();const u=new URL(location.href);if(u.searchParams.has('producto')){u.searchParams.delete('producto');history.replaceState(null,'',u.pathname+u.search+u.hash)}});
 $('#productDetailClose')?.addEventListener('click',()=>dialog?.close());
 dialog?.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});
 function badge(s){const b=document.createElement('span');b.className='sm2-badge sm2-badge-'+s.kind;b.textContent=s.text;if(s.hint)b.title=s.hint;if(s.level)b.dataset.compat=s.level;return b}
 function sorted(list){
  const mode=sortSel?.value||'relevancia';
  if(mode==='precio-asc')return [...list].sort((a,b)=>(a.quoteOnly?Infinity:a.price)-(b.quoteOnly?Infinity:b.price));
  if(mode==='precio-desc')return [...list].sort((a,b)=>(b.quoteOnly?-1:b.price)-(a.quoteOnly?-1:a.price));
  return list;
 }
 function skeleton(){grid.replaceChildren();for(let i=0;i<6;i++){const s=document.createElement('div');s.className='sm2-skeleton-card';s.setAttribute('aria-hidden','true');s.innerHTML='<span></span><i></i><i></i><b></b>';grid.append(s)}}
 function emptyState(){
  const box=$('#noResults');if(!box)return;box.replaceChildren();
  const q=search.value.trim();
  const h=document.createElement('h3');h.textContent=q?`No encontramos «${q}» en el catálogo`:'No hay productos con estos filtros';
  const p=document.createElement('p');p.textContent='Podemos buscarlo por ti. Envíanos lo que necesitas y te responderemos con disponibilidad y precio. No podemos garantizar conseguirlo hasta confirmarlo con nuestros proveedores.';
  const actions=document.createElement('div');actions.className='sm2-actions';
  const req=document.createElement('a');req.className='button button-primary';req.textContent='Solicitar este repuesto';
  const u=new URL('index.html',location.href);if(q)u.searchParams.set('repuesto',q.slice(0,120));u.hash='cotizar';req.href=u.href;
  req.addEventListener('click',()=>SM?.track('part_request_start',{source:'no_results'}));
  const w=document.createElement('a');w.className='button button-outline';w.textContent='Preguntar por WhatsApp';w.target='_blank';w.rel='noopener noreferrer';w.href=SM?SM.wa.url(SM.wa.message(q?'Busco este repuesto y no lo encontré en la tienda: '+q+'.':'No encontré el repuesto que busco en la tienda.')):'https://wa.me/56922524480';
  actions.append(req,w);
  if(q||category||fitmentActive()){const c=document.createElement('button');c.type='button';c.className='button button-outline';c.textContent='Quitar filtros';c.addEventListener('click',clearAll);actions.append(c)}
  box.append(h,p,actions);
 }
 function card(p){
  const article=document.createElement('article');article.className='product-card sm2-card';
  const top=document.createElement('div');top.className='product-image';
  const img=document.createElement('img');img.loading='lazy';img.decoding='async';img.width=640;img.height=480;img.src=photoForProduct(p);img.alt=p.name;
  img.addEventListener('error',()=>{img.src=photoForProduct({...p,id:'_',imagePath:null});},{once:true});
  const label=document.createElement('span');label.className='product-label';label.textContent=p.quoteOnly?'A cotizar':p.imagePath?'Foto del producto':'Imagen referencial';top.append(img,label);
  if(SM&&!p.quoteOnly){
   const fav=document.createElement('button');fav.type='button';fav.className='sm2-fav';const paint=()=>{const on=SM.favs.has(p.id);fav.setAttribute('aria-pressed',String(on));fav.setAttribute('aria-label',(on?'Quitar de favoritos: ':'Guardar en favoritos: ')+p.name);fav.textContent=on?'♥':'♡'};paint();
   fav.addEventListener('click',()=>{const on=SM.favs.toggle(p);paint();drawFavCount();toast(on?'Guardado en favoritos':'Quitado de favoritos')});top.append(fav);
  }
  const content=document.createElement('div');content.className='product-content';
  const cat=document.createElement('span');cat.className='product-category';cat.textContent=p.category;
  const name=document.createElement('h3');const nameBtn=document.createElement('button');nameBtn.type='button';nameBtn.className='sm2-card-title';nameBtn.textContent=p.name;nameBtn.addEventListener('click',()=>showDetails(p.id));name.append(nameBtn);
  const code=document.createElement('p');code.className='sm2-code';code.textContent='Cód. '+p.id+(p.oem?' · OEM '+p.oem:'');
  const meta=document.createElement('div');meta.className='sm2-card-meta';const st=compatState(p),av=availabilityText(p);if(av)meta.append(badge(av));if(st)meta.append(badge(st));
  const bottom=document.createElement('div');bottom.className='product-bottom';
  const price=document.createElement('div');price.className='product-price';price.textContent=p.quoteOnly?'A consultar':money(p.price);
  const add=document.createElement('button');add.type='button';add.disabled=!catalogReady||av?.kind==='bad';add.className='add-product sm2-add';add.textContent=p.quoteOnly?'Cotizar':'Agregar';if(p.quoteOnly)add.classList.add('sm-quote-button');add.setAttribute('aria-label',(p.quoteOnly?'Cotizar: ':'Agregar al carrito: ')+p.name);add.addEventListener('click',()=>{if(p.quoteOnly)location.href=quoteHref(p);else{addToCart(p.id);add.classList.add('sm2-added');setTimeout(()=>add.classList.remove('sm2-added'),700)}});
  bottom.append(price,add);
  const row=document.createElement('div');row.className='sm2-card-actions';
  const detail=document.createElement('button');detail.type='button';detail.className='sm-product-more';detail.textContent='Ver ficha';detail.addEventListener('click',()=>showDetails(p.id));
  const ask=document.createElement('button');ask.type='button';ask.className='sm-product-more';ask.textContent='Consultar compatibilidad';ask.hidden=!!p.quoteOnly;ask.addEventListener('click',()=>{SM?.track('compatibility_request',{product_id:p.id});window.open(SM?SM.wa.url(compatMessage(p)):'https://wa.me/56922524480','_blank','noopener,noreferrer')});
  row.append(detail,ask);
  content.append(cat,name,code,meta,bottom,row);
  if(SM&&!p.quoteOnly){const lab=document.createElement('label');lab.className='sm2-compare-check';const cb=document.createElement('input');cb.type='checkbox';cb.checked=SM.compare.has(p.id);cb.addEventListener('change',()=>{const r=SM.compare.toggle({id:p.id,name:p.name,category:p.category,price:p.price,details:p.details,imagePath:p.imagePath,oem:p.oem||'',stock:p.stock,fitDeclared:p.fitDeclared||''});if(!r.ok){cb.checked=false;toast(r.msg)}});lab.append(cb,document.createTextNode(' Comparar'));content.append(lab)}
  article.append(top,content);return article;
 }
 function draw(){
  grid.replaceChildren();
  const count=$('#catalogCount'), empty=$('#noResults');
  if(!catalogReady){if(count)count.textContent='Consultando el catálogo actualizado…';if(empty)empty.hidden=true;skeleton();return}
  const found=sorted(productList);
  if(count)count.textContent=catalogTotal===1?'1 producto encontrado':`${catalogTotal.toLocaleString('es-CL')} productos encontrados`;
  const pages=Math.max(1,Math.ceil(catalogTotal/PAGE_SIZE));pageLabel.textContent=pages>1?`Página ${page+1} de ${pages}`:'';prev.hidden=next.hidden=pages<=1;prev.disabled=page===0;next.disabled=page+1>=pages;
  const sortNote=$('#sortNote');if(sortNote)sortNote.hidden=!(sortSel?.value!=='relevancia'&&pages>1);
  const frag=document.createDocumentFragment();found.forEach((p,i)=>{const c=card(p);c.style.setProperty('--i',Math.min(i,12));frag.append(c)});grid.append(frag);
  if(empty){empty.hidden=found.length>0;if(!found.length)emptyState()}
  if(!linkOpened&&requestedProduct&&catalogReady){linkOpened=true;if(pById(requestedProduct)){showDetails(requestedProduct)}else{toast('El producto compartido ya no está disponible')}}
 }
 function paintChips(){
  const box=$('#activeFilters');if(!box)return;box.replaceChildren();
  const chips=[];
  if(search.value.trim())chips.push(['Búsqueda: '+search.value.trim(),()=>{search.value='';}]);
  if(category)chips.push(['Categoría: '+category,()=>{category='';refreshCategoryButtons();markCategory()}]);
  if(fitmentActive())chips.push(['Vehículo: '+(fitmentLabel()||'sin datos válidos')+(fitCriteria().yearInvalid?' (año no verificado)':''),()=>{for(const id of ['#fitBrand','#fitModel','#fitYear','#fitEngine'])if($(id))$(id).value='';const t=$('#fitOnly');if(t)t.checked=false}]);
  for(const [text,fn] of chips){const b=document.createElement('button');b.type='button';b.className='sm2-filter-chip';b.textContent=text+' ×';b.setAttribute('aria-label','Quitar filtro '+text);b.addEventListener('click',()=>{fn();page=0;loadPage()});box.append(b)}
  if(chips.length>1){const all=document.createElement('button');all.type='button';all.className='sm2-link';all.textContent='Limpiar todo';all.addEventListener('click',clearAll);box.append(all)}
  box.hidden=!chips.length;
 }
 function clearAll(){search.value='';category='';for(const id of ['#fitBrand','#fitModel','#fitYear','#fitEngine'])if($(id))$(id).value='';const t=$('#fitOnly');if(t)t.checked=false;markCategory();page=0;loadPage()}
 function markCategory(){$('#productFilters').querySelectorAll('button[data-category]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.category===category)))}
 $('#productFilters').addEventListener('click',e=>{
  const btn=e.target.closest('button[data-category]');if(!btn)return;
  category=btn.dataset.category;markCategory();SM?.track('filter_category',{category});
  clearTimeout(debounce);page=0;loadPage();
 });
 new MutationObserver(markCategory).observe($('#productFilters'),{childList:true});
 async function fetchPage(q,fc=fitCriteria()){
  return catalogRequest('rpc/sm_catalog_fitment_v3',{p_query:q,p_category:category,p_offset:page*PAGE_SIZE,p_brand:fc.brand,p_model:fc.model,p_year:fc.year,p_engine:fc.engine});
 }
 async function loadPage(){
  if(!catalogReady)return;const serial=++requestNo;prev.disabled=next.disabled=true;$('#catalogCount').textContent='Buscando…';$('#noResults').hidden=true;if(notice)notice.hidden=true;skeleton();paintChips();
  const raw=search.value.trim();const fc=fitCriteria();fitYearFeedback();
  try{
    let result=await fetchPage(raw,fc);usedQuery=raw;
    if(serial!==requestNo)return;if(!Array.isArray(result?.items)||!Number.isSafeInteger(result.total))throw Error('Respuesta inválida');
    // Sinónimos y errores comunes: solo si la búsqueda exacta no devolvió resultados.
    if(result.total===0&&raw&&page===0&&SM){
      for(const alt of SM.searchCandidates(raw).slice(1)){
        const r=await fetchPage(alt,fc);if(serial!==requestNo)return;
        if(Array.isArray(r?.items)&&r.total>0){result=r;usedQuery=alt;break}
      }
    }
    catalogTotal=result.total;if(page>0&&page*PAGE_SIZE>=catalogTotal){page=Math.max(0,Math.ceil(catalogTotal/PAGE_SIZE)-1);return loadPage();}
    const declared=fitmentLabel(fc),unverified=fitmentUnverified(fc);
    const missing=fitMissing(fc);
    productList=result.items.filter(validCatalogItem).map(mapProduct).map(p=>declared&&!p.quoteOnly?{...p,fitDeclared:declared,fitUnverified:unverified,fitMissing:missing}:p);for(const p of productList)if(!p.quoteOnly&&cart[p.id])cartProducts.set(p.id,p);renderCart();draw();
    if(notice&&usedQuery!==raw){notice.textContent=`No encontramos «${raw}». Mostramos resultados para «${usedQuery}».`;notice.hidden=false}
    if(raw){SM?.track(catalogTotal?'search':'search_no_results',{query_length:raw.length,results:catalogTotal});if(catalogTotal)SM?.history.add(raw)}
    const u=new URL(location.href);raw?u.searchParams.set('q',raw):u.searchParams.delete('q');category?u.searchParams.set('categoria',category):u.searchParams.delete('categoria');history.replaceState(null,'',u.pathname+u.search+u.hash);
  }catch(e){if(serial!==requestNo)return;grid.textContent='No pudimos cargar esta búsqueda. Revisa tu conexión e intenta nuevamente.';$('#catalogCount').textContent='Error de conexión';prev.disabled=page===0;next.disabled=true;pageLabel.textContent='';console.warn(e);}
 }
 prev.addEventListener('click',()=>{if(page>0){page--;loadPage();grid.scrollIntoView({block:'start'})}});next.addEventListener('click',()=>{page++;loadPage();grid.scrollIntoView({block:'start'})});
 search.addEventListener('input',()=>{clearTimeout(debounce);++requestNo;prev.disabled=next.disabled=true;page=0;debounce=setTimeout(loadPage,320);});
 sortSel?.addEventListener('change',()=>{SM?.track('sort',{mode:sortSel.value});draw()});
 $('#fitYear')?.setAttribute('max',String(FIT_YEAR_MAX));$('#fitYear')?.addEventListener('input',fitYearFeedback);
 for(const id of ['#fitBrand','#fitModel','#fitYear','#fitEngine'])$(id)?.addEventListener('change',()=>{fitYearFeedback();page=0;SM?.track('filter_vehicle',{});loadPage();});
 $('#fitClear')?.addEventListener('click',()=>{for(const id of ['#fitBrand','#fitModel','#fitYear','#fitEngine'])if($(id))$(id).value='';const t=$('#fitOnly');if(t)t.checked=false;page=0;loadPage();});
 // "Mi vehículo": completar el filtro de fichas solo si el cliente lo pide.
 const fitOnly=$('#fitOnly');
 function syncFitFromVehicle(){const v=SM?.vehicle.get();if(!fitOnly)return;fitOnly.disabled=!v||!v.brand;if(fitOnly.checked&&v){$('#fitBrand').value=v.brand||'';$('#fitModel').value=v.model||'';$('#fitYear').value=v.year||'';$('#fitEngine').value=v.engine||'';fitYearFeedback();}}
 fitOnly?.addEventListener('change',()=>{if(fitOnly.checked)syncFitFromVehicle();else for(const id of ['#fitBrand','#fitModel','#fitYear','#fitEngine'])if($(id))$(id).value='';page=0;loadPage()});
 document.addEventListener('sm:vehicle',()=>{syncFitFromVehicle();if(catalogReady){if(fitOnly?.checked)loadPage();else draw()}});
 // V3.0 fase 2: «Ver repuestos para mi vehículo» desde la portada llega con ?vehiculo=1.
 if(fitOnly&&params.get('vehiculo')==='1'&&SM?.vehicle.get()?.brand)fitOnly.checked=true;
 syncFitFromVehicle();
 setupSuggestions(search,{onPick:q=>{search.value=q;page=0;loadPage()},categories:()=>categoryNames,onCategory:c=>{category=c;search.value='';markCategory();page=0;loadPage()}});
 setupCompareTray();setupFavorites();
 if(location.hash==='#buscar')setTimeout(()=>search.focus(),300);
 repaintStore=loadPage;
}
/* Sugerencias accesibles (combobox): historial local, categorías reales y sinónimos. */
function setupSuggestions(input,{onPick,categories,onCategory,live}){
 if(!input||!window.SM)return;const SM=window.SM;
 const wrap=input.closest('.searchbox, .sm2-hero-search')||input.parentElement;wrap.classList.add('sm2-suggest-wrap');
 const list=document.createElement('ul');list.className='sm2-suggest';list.id=input.id+'Suggest';list.setAttribute('role','listbox');list.hidden=true;wrap.append(list);
 input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls',list.id);input.setAttribute('aria-expanded','false');
 let items=[],active=-1,liveSerial=0;
 const close=()=>{list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');active=-1};
 function render(groups){
  list.replaceChildren();items=[];
  for(const g of groups){if(!g.items.length)continue;const h=document.createElement('li');h.className='sm2-suggest-head';h.setAttribute('role','presentation');h.textContent=g.title;
   if(g.clear){const c=document.createElement('button');c.type='button';c.textContent='Borrar';c.addEventListener('mousedown',e=>{e.preventDefault();SM.history.clear();update()});h.append(c)}list.append(h);
   for(const it of g.items){const li=document.createElement('li');li.id=list.id+'-'+items.length;li.setAttribute('role','option');li.className='sm2-suggest-item';
    if(it.img){const im=document.createElement('img');im.src=it.img;im.alt='';im.width=40;im.height=40;im.loading='lazy';li.append(im)}
    const t=document.createElement('span');t.textContent=it.label;li.append(t);if(it.meta){const m=document.createElement('small');m.textContent=it.meta;li.append(m)}
    li.addEventListener('mousedown',e=>{e.preventDefault();pick(it)});list.append(li);items.push(it)}}
  const show=items.length>0&&document.activeElement===input;list.hidden=!show;input.setAttribute('aria-expanded',String(show));active=-1;
 }
 function pick(it){close();if(it.href){location.href=it.href;return}if(it.category)onCategory?.(it.category);else{SM.history.add(it.value);onPick(it.value)}}
 async function update(){
  const q=input.value.trim(),nq=SM.deaccent(q).toLowerCase();
  const groups=[];
  if(!q){groups.push({title:'Búsquedas recientes',clear:true,items:SM.history.list().map(v=>({label:v,value:v}))});groups.push({title:'Categorías',items:(categories?.()||[]).slice(0,6).map(c=>({label:c,category:c,meta:'Categoría'}))});render(groups);return}
  const alts=SM.searchCandidates(q).slice(1).filter(a=>SM.deaccent(a).toLowerCase()!==nq).slice(0,2);
  groups.push({title:'Sugerencias',items:alts.map(a=>({label:a,value:a,meta:'Término relacionado'}))});
  groups.push({title:'Categorías',items:(categories?.()||[]).filter(c=>SM.deaccent(c).toLowerCase().includes(nq.slice(0,4))).slice(0,3).map(c=>({label:c,category:c,meta:'Categoría'}))});
  groups.push({title:'Recientes',items:SM.history.list().filter(h=>SM.deaccent(h).toLowerCase().includes(nq)&&h.toLowerCase()!==q.toLowerCase()).slice(0,3).map(v=>({label:v,value:v}))});
  render(groups);
  if(live&&q.length>=2){const serial=++liveSerial;try{const r=await catalogRequest('rpc/sm_catalog_fitment_v3',{p_query:q,p_category:'',p_offset:0,p_brand:'',p_model:'',p_year:null,p_engine:''});if(serial!==liveSerial||input.value.trim()!==q)return;let its=Array.isArray(r?.items)?r.items:[];
    if(!its.length)for(const a of SM.searchCandidates(q).slice(1)){const r2=await catalogRequest('rpc/sm_catalog_fitment_v3',{p_query:a,p_category:'',p_offset:0,p_brand:'',p_model:'',p_year:null,p_engine:''});if(serial!==liveSerial)return;if(r2?.items?.length){its=r2.items;break}}
    const prods=its.filter(validCatalogItem).map(mapProduct).slice(0,5).map(p=>{const u=new URL('tienda.html',location.href);u.searchParams.set('producto',p.id);return {label:p.name,meta:p.quoteOnly?'A cotizar':money(p.price),img:photoForProduct(p),href:u.href}});
    groups.unshift({title:prods.length?'Productos':'Sin coincidencias exactas',items:prods.length?prods:[{label:'Solicitar «'+q.slice(0,40)+'» por cotización',href:(()=>{const u=new URL('index.html',location.href);u.searchParams.set('repuesto',q.slice(0,120));u.hash='cotizar';return u.href})()}]});render(groups)}catch{}}
 }
 let t;input.addEventListener('input',()=>{clearTimeout(t);t=setTimeout(update,live?220:60)});input.addEventListener('focus',update);input.addEventListener('blur',()=>setTimeout(close,120));
 input.addEventListener('keydown',e=>{
  if(e.key==='Escape'){if(!list.hidden){e.stopPropagation();close()}return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){if(list.hidden||!items.length)return;e.preventDefault();active=(active+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;list.querySelectorAll('[role=option]').forEach((li,i)=>li.setAttribute('aria-selected',String(i===active)));input.setAttribute('aria-activedescendant',list.id+'-'+active);return}
  if(e.key==='Enter'){if(active>=0&&!list.hidden){e.preventDefault();pick(items[active])}else{close();const q=input.value.trim();if(q)SM.history.add(q)}}
 });
}
function setupCompareTray(){
 const SM=window.SM;if(!SM||!$('#productsGrid'))return;
 const tray=document.createElement('div');tray.className='sm2-compare-tray';tray.hidden=true;tray.setAttribute('role','region');tray.setAttribute('aria-label','Productos para comparar');
 const txt=document.createElement('span');const go=document.createElement('button');go.type='button';go.className='button button-primary';go.textContent='Comparar';const clr=document.createElement('button');clr.type='button';clr.className='sm2-link';clr.textContent='Limpiar';
 tray.append(txt,clr,go);document.body.append(tray);
 const dlg=document.createElement('dialog');dlg.className='sm2-dialog sm2-compare-dialog';dlg.setAttribute('aria-labelledby','smCmpTitle');document.body.append(dlg);
 dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
 const paint=()=>{const l=SM.compare.list();tray.hidden=!l.length;txt.textContent=l.length===1?'1 producto seleccionado · elige otro para comparar':l.length+' productos seleccionados';go.disabled=l.length<2;go.textContent='Comparar ('+l.length+')';document.querySelectorAll('.sm2-compare-check input').forEach(cb=>{const id=cb.closest('.sm2-card')?.querySelector('.sm2-code')?.textContent.match(/Cód\. ([a-z0-9-]+)/)?.[1];if(id)cb.checked=SM.compare.has(id)})};
 clr.addEventListener('click',()=>SM.compare.clear());document.addEventListener('sm:compare',paint);paint();
 go.addEventListener('click',()=>{
  const l=SM.compare.list();SM.track('compare_open',{count:l.length});
  dlg.replaceChildren();const head=document.createElement('div');head.className='sm2-dialog-head';const h=document.createElement('h2');h.id='smCmpTitle';h.textContent='Comparar productos';const x=document.createElement('button');x.type='button';x.className='sm2-x';x.textContent='×';x.setAttribute('aria-label','Cerrar comparación');x.onclick=()=>dlg.close();head.append(h,x);
  const note=document.createElement('p');note.className='sm2-help';note.textContent='Comparamos solo la información registrada en el catálogo. No indicamos que un producto sea mejor que otro: si tienes dudas, consúltanos.';
  const scroller=document.createElement('div');scroller.className='sm2-table-scroll';scroller.tabIndex=0;scroller.setAttribute('aria-label','Tabla comparativa, desplazable');
  const table=document.createElement('table');table.className='sm2-compare-table';
  const rows=[['Producto',p=>{const d=document.createElement('div');const im=document.createElement('img');im.src=photoForProduct(p);im.alt='';im.width=90;im.height=68;const s=document.createElement('strong');s.textContent=p.name;d.append(im,s);return d}],['Precio',p=>money(p.price)],['Categoría',p=>p.category],['Código',p=>p.id],['Código OEM',p=>p.oem||'No registrado'],['Disponibilidad',p=>availabilityText(p)?.text||'Consultar'],['Compatibilidad',p=>compatState(p)?.text||'—'],['Garantía',()=>'Según condiciones comerciales'],['Descripción',p=>p.details||'Sin descripción registrada']];
  const prices=l.map(p=>p.price);
  for(const [label,fn] of rows){const tr=document.createElement('tr');const th=document.createElement('th');th.scope='row';th.textContent=label;tr.append(th);
   const vals=l.map(p=>{const v=fn(p);return typeof v==='string'?v:v});const strs=vals.map(v=>typeof v==='string'?v:'');const differs=strs.every(Boolean)&&new Set(strs).size>1;
   l.forEach((p,i)=>{const td=document.createElement('td');const v=vals[i];if(typeof v==='string')td.textContent=v;else td.append(v);if(differs&&label!=='Descripción')td.classList.add('sm2-diff');if(label==='Precio'&&p.price===Math.min(...prices)&&new Set(prices).size>1){const s=document.createElement('small');s.textContent=' (menor precio)';td.append(s)}tr.append(td)});table.append(tr)}
  const tr=document.createElement('tr');const th=document.createElement('th');th.scope='row';th.textContent='Acción';tr.append(th);
  for(const p of l){const td=document.createElement('td');const b=document.createElement('button');b.type='button';b.className='button button-primary';b.textContent='Agregar';b.onclick=()=>{addToCart(p.id)};td.append(b);tr.append(td)}table.append(tr);
  scroller.append(table);dlg.append(head,note,scroller);dlg.showModal();x.focus();
 });
}
// Consulta TODOS los favoritos (hasta 60) en lotes de 25 para no exceder el largo de URL.
const FAV_BATCH=25;
async function loadFavProducts(ids){
 ids=[...new Set(ids.filter(id=>/^[a-z0-9-]{3,50}$/.test(id)))];if(!ids.length)return [];
 const batches=[];for(let i=0;i<ids.length;i+=FAV_BATCH)batches.push(ids.slice(i,i+FAV_BATCH));
 const parts=await Promise.all(batches.map(b=>catalogRequest('store_products?select=id,name,category,details,price_clp,image_path,active&active=eq.true&id=in.('+b.join(',')+')')));
 return parts.flatMap(data=>Array.isArray(data)?data.filter(validProduct).map(mapProduct):[]);
}
function drawFavCount(){const n=window.SM?.favs.list().length||0;const b=$('#favOpen');if(b){b.textContent='♡ Favoritos'+(n?' ('+n+')':'');b.hidden=false}}
function setupFavorites(){
 const SM=window.SM,btn=$('#favOpen');if(!SM||!btn)return;drawFavCount();
 const dlg=document.createElement('dialog');dlg.className='sm2-dialog';dlg.setAttribute('aria-labelledby','smFavTitle');document.body.append(dlg);dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
 btn.addEventListener('click',async()=>{
  dlg.replaceChildren();const head=document.createElement('div');head.className='sm2-dialog-head';const h=document.createElement('h2');h.id='smFavTitle';h.textContent='Mis favoritos';const x=document.createElement('button');x.type='button';x.className='sm2-x';x.textContent='×';x.setAttribute('aria-label','Cerrar favoritos');x.onclick=()=>dlg.close();head.append(h,x);
  const body=document.createElement('div');body.className='sm2-fav-list';body.textContent='Consultando precios actuales…';const note=document.createElement('p');note.className='sm2-help';note.textContent='Guardados en este navegador. Mostramos el precio y la disponibilidad vigentes del catálogo.';dlg.append(head,note,body);dlg.showModal();
  const saved=SM.favs.list();if(!saved.length){body.textContent='Aún no guardas productos. Toca ♡ en un producto para guardarlo.';return}
  try{const live=await loadFavProducts(saved.map(f=>f.id));body.replaceChildren();
   for(const f of saved){const p=live.find(x=>x.id===f.id);const row=document.createElement('div');row.className='sm2-fav-row';const im=document.createElement('img');im.alt='';im.width=56;im.height=56;im.src=p?photoForProduct(p):photoForProduct({id:'_'});const t=document.createElement('div');const s=document.createElement('strong');s.textContent=p?p.name:f.name;const m=document.createElement('small');m.textContent=p?money(p.price):'Ya no está disponible en el catálogo';t.append(s,m);row.append(im,t);
    if(p){const a=document.createElement('button');a.type='button';a.className='button button-primary';a.textContent='Agregar';a.onclick=()=>{cartProducts.set(p.id,p);addToCart(p.id)};row.append(a)}
    const r=document.createElement('button');r.type='button';r.className='sm2-link';r.textContent='Quitar';r.onclick=()=>{SM.favs.toggle({id:f.id,name:f.name});row.remove();drawFavCount()};row.append(r);body.append(row)}}
  catch{body.textContent='No pudimos consultar los precios actuales. Intenta nuevamente.'}
 });
}

function initializeApp(){
 setupUI();
 setupMailForms();
 setupStore();
 setupReveals();
 setupQuoteHelpers();
 loadEditableCatalog();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initializeApp,{once:true});
else initializeApp();
