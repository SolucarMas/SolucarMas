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
const icons={
moon:'<path d="M20.5 13A9 9 0 0 1 11 3.5 9 9 0 1 0 20.5 13Z"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',cart:'<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 2h3l3 14h14l2-10H5"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',x:'<path d="m5 5 14 14M19 5 5 19"/>',arrow:'<path d="M5 12h14m-7-7 7 7-7 7"/>',up:'<path d="m5 14 7-7 7 7M12 7v14"/>',bag:'<path d="M4 7h16l-1 14H5L4 7Zm4 0V6a4 4 0 0 1 8 0v1"/>',truck:'<path d="M3 5h11v12H3zM14 10h4l3 3v4h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',package:'<path d="m12 2 9 5-9 5-9-5 9-5Zm-9 5v10l9 5 9-5V7M12 12v10"/>',check:'<circle cx="12" cy="12" r="9"/><path d="m7.5 12 3 3 6-6"/>',shield:'<path d="m12 2 8 4v6c0 5-3 8-8 10-5-2-8-5-8-10V6l8-4Z"/><path d="m9 12 2 2 4-4"/>',filter:'<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M8 8h8M8 12h8M8 16h8"/>',oil:'<path d="M8 3h8v3H8zM7 6h10l2 4v11H5V10l2-4Z"/><path d="M8 13h8M12 10v7"/>',brake:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/>',light:'<path d="M9 18h6m-5 3h4M8 15a7 7 0 1 1 8 0l-1 3H9l-1-3Z"/>',wiper:'<path d="M3 19c7-13 11-13 18 0M5 17l14-9"/>'};
const $=sel=>document.querySelector(sel);
let catalogReady=false;let repaintStore=null;
const catalogConfig=()=>window.SOLUCAR_AUTH_CONFIG||{};
/* Imagen de reemplazo: dibujo de la categoría (iconos-repuestos.js) sobre el color de la vitrina. */
function categoryPicture(category){
 const drawing=window.SMIconos?window.SMIconos.svg(category,200).replace('<svg ','<svg x="100" y="100" ').replace(' class="ico-rep"','').replace('currentColor','#00183c'):'';
 return 'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><style>.tr{stroke:#cc0c14}.rr{fill:#cc0c14;stroke:#cc0c14}</style>'+drawing+'</svg>');
}
const hasPhoto=p=>!p.quoteOnly&&!!(p.imagePath||window.SMIconos?.fotoLocal?.(p.id));
function photoForProduct(p){
 if(p.quoteOnly){
   return categoryPicture(p.category);
 }

 const config=catalogConfig();
 if(p.imagePath && /^[a-zA-Z0-9_./-]{1,240}$/.test(p.imagePath) && config.url){
   return config.url.replace(/\/$/,'')+'/storage/v1/object/public/store-products/'+p.imagePath.split('/').map(encodeURIComponent).join('/');
 }
 return window.SMIconos?.fotoLocal?.(p.id)||categoryPicture(p.category);
}
let categoriesPromise=null;
function loadCategories(){
 if(categoriesPromise)return categoriesPromise;
 const key='solucar-categorias-v2';
 try{const c=JSON.parse(sessionStorage.getItem(key)||'null');if(c&&Date.now()-c.at<600000&&Array.isArray(c.list)&&c.list.length){categoryNames=c.list;return categoriesPromise=Promise.resolve(c.list)}}catch{}
 return categoriesPromise=catalogRequest('rpc/sm_categories_public_v2',{}).then(cats=>{
   if(!Array.isArray(cats))throw Error('Categorías inválidas');
   categoryNames=cats.filter(c=>typeof c==='string'&&c.trim());
   try{sessionStorage.setItem(key,JSON.stringify({at:Date.now(),list:categoryNames}))}catch{}
   return categoryNames;
 }).catch(error=>{categoriesPromise=null;throw error});
}
function categoryButton(name,pressed){
 const b=document.createElement('button');b.type='button';b.dataset.category=name;b.setAttribute('aria-pressed',String(pressed));
 if(window.SMIconos)b.innerHTML=window.SMIconos.svg(name||'*',32);
 const t=document.createElement('span');t.textContent=name||'Todos';b.append(t);return b;
}
function refreshCategoryButtons(){
 for(const rail of document.querySelectorAll('.rubros')){
   const current=rail.querySelector('[aria-pressed="true"]')?.dataset.category||'',names=['',...(window.SMMR?.categories(categoryNames)||categoryNames)];
   rail.replaceChildren(...names.map(name=>categoryButton(name,name===current||(!names.includes(current)&&name===''))));
 }
}
/* Nombre del producto sin cortar códigos ni medidas («5W-30», «6PK-1195») al final de la línea. */
function productName(name){return name.split(/(\s+)/).map(w=>{if(!/-/.test(w)||!/\d/.test(w)||w.length>17)return w;const s=document.createElement('span');s.className='sin-corte';s.textContent=w;return s})}
function mapProduct(p){return {id:p.id,name:p.name,category:p.category,details:p.details||'',price:p.price_clp,imagePath:p.image_path,quoteOnly:p.quote_only===true,stock:Number.isInteger(p.stock)?p.stock:null,oem:typeof p.oem==='string'?p.oem.trim().slice(0,60):'',applications:Array.isArray(p.applications)?p.applications:null,rulesError:!!p.rulesError};}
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
 if(repaintStore)loadCategories().then(refreshCategoryButtons).catch(error=>{refreshCategoryButtons();console.warn('Categorías:',error)});
 try{
   const ids=Object.keys(cart).filter(id=>/^[a-z0-9-]{3,50}$/.test(id)&&Number.isInteger(cart[id])&&cart[id]>=1&&cart[id]<=20);
   const requested=$('#productsGrid')?new URLSearchParams(location.search).get('producto'):null; // en la portada, ?producto= es para cotizar
   if(requested){
     if(/^consulta-[0-9]{4}$/.test(requested)){
       const data=await catalogRequest('sm_quote_catalog?select=id,name,category&active=eq.true&id=eq.'+requested);
       if(Array.isArray(data)&&data[0])linkedQuotes.set(requested,mapProduct({...data[0],details:'Solicita precio, disponibilidad y compatibilidad con tu vehículo.',price_clp:null,quote_only:true}));
     }else if(/^[a-z0-9-]{3,50}$/.test(requested)&&!ids.includes(requested))ids.push(requested);
   }
   for(let i=0;i<ids.length;i+=50){
     const data=await catalogRequest('store_products?select=id,name,category,details,price_clp,image_path,active&active=eq.true&id=in.('+ids.slice(i,i+50).join(',')+')');
     if(!Array.isArray(data))throw Error('Catálogo inválido');
     data.filter(validProduct).map(mapProduct).forEach(p=>cartProducts.set(p.id,p));
   }
   const before=Object.keys(cart).length;
   catalogReady=true;normalizeCart();try{localStorage.setItem(SETTINGS.cartKey,JSON.stringify(cart))}catch{}
   if(Object.keys(cart).length<before)toast('Se retiraron productos que ya no están disponibles.');
   renderCart();document.dispatchEvent(new CustomEvent('sm:catalog',{detail:{ready:true}}));
   if(repaintStore)await repaintStore();
 }catch(e){
   catalogReady=false;renderCart();console.warn('Catálogo:',e);
   document.dispatchEvent(new CustomEvent('sm:catalog',{detail:{ready:false}}));
 }
}

const money=value=>new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(value);
const safeLoad=(key,fallback)=>{try{const value=JSON.parse(localStorage.getItem(key));return value??fallback}catch{return fallback}};
const icon=(name,size=22)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.package}</svg>`;
const makeMail=(subject,body)=>{const uri='mailto:'+SETTINGS.contactEmail+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);window.location.href=uri};
const reducedMotion=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
let cart=safeLoad(SETTINGS.cartKey,{});
if(!cart||Array.isArray(cart)||typeof cart!=='object')cart={};
let toastTimer;
function toast(message){const node=$('#toast');if(!node)return;node.textContent=message;node.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.classList.remove('show'),3100)}

/* ---------- Carrito ---------- */
function normalizeCart(){if(!catalogReady)return;for(const id of Object.keys(cart)){if(!cartProducts.has(id)||!Number.isInteger(cart[id])||cart[id]<1||cart[id]>20)delete cart[id]}}
function saveCart(){normalizeCart();try{localStorage.setItem(SETTINGS.cartKey,JSON.stringify(cart))}catch{}renderCart()}
function cartLines(){normalizeCart();return [...cartProducts.values()].filter(p=>cart[p.id]).map(p=>({...p,qty:cart[p.id]}))}
function cartSum(){return cartLines().reduce((sum,p)=>sum+p.price*p.qty,0)}
function addToCart(id){
 if(!catalogReady){toast('Espera a que carguen los precios actuales.');return false}
 const p=productList.find(p=>p.id===id)||cartProducts.get(id);if(!p||p.quoteOnly)return false;
 if(!cart[id]&&Object.keys(cart).length>=8){toast('Puedes comprar hasta 8 productos distintos por pedido.');return false}
 cartProducts.set(id,p);cart[id]=Math.min(20,(cart[id]||0)+1);saveCart();toast('Agregado al carrito: '+p.name);
 window.SM?.track('add_to_cart',{product_id:id});return true;
}
function adjustQty(id,delta){const next=(cart[id]||0)+delta;if(next<=0)delete cart[id];else cart[id]=Math.min(20,next);saveCart()}
/* Control «− 1 +»: el mismo en la tarjeta, la ficha y el carrito. */
function quantityControl(p){
 const box=document.createElement('div');box.className='cantidad';box.setAttribute('role','group');box.setAttribute('aria-label','Cantidad de '+p.name);
 const make=(text,label,delta)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.dataset.delta=String(delta);b.setAttribute('aria-label',label+p.name);b.addEventListener('click',()=>adjustQty(p.id,delta));return b};
 const minus=make('−','Quitar una unidad de ',-1),plus=make('+','Agregar una unidad de ',1);plus.disabled=(cart[p.id]||0)>=20;
 const n=document.createElement('span');n.className='qty-no';n.textContent=String(cart[p.id]||0);n.setAttribute('aria-live','polite');
 box.append(minus,n,plus);return box;
}
function renderCart(){
 const lines=cartLines(),count=lines.reduce((s,p)=>s+p.qty,0),badge=$('#cartBadge'),opener=$('#cartOpen');
 if(badge){
   const before=Number(badge.textContent)||0;badge.textContent=String(count);badge.dataset.count=String(count);
   if(window.__smCartReady&&count>before&&!reducedMotion()){badge.classList.remove('salta');void badge.offsetWidth;badge.classList.add('salta')}
   window.__smCartReady=true;
 }
 if(opener)opener.setAttribute('aria-label',count?'Carrito, '+count+(count===1?' producto':' productos'):'Carrito de compras, vacío');
 const total=$('#cartTotal');if(total)total.textContent=money(cartSum());
 const root=$('#cartItems');
 if(root){
   const focused=root.contains(document.activeElement)?{id:document.activeElement.closest('[data-id]')?.dataset.id,delta:document.activeElement.dataset.delta}:null;
   root.replaceChildren();
   if(!lines.length){
     root.innerHTML='<div class="empty-cart">'+(window.SMIconos?window.SMIconos.svg('caja',72):icon('bag',48))+'<h3>Tu carrito está vacío</h3><p>Agrega productos del catálogo y aparecerán aquí.</p><a class="button button-primary" href="tienda.html">Ir al catálogo</a></div>';
   }
   for(const p of lines){
     const row=document.createElement('div');row.className='cart-line';row.dataset.id=p.id;
     const thumb=document.createElement('img');thumb.src=photoForProduct(p);thumb.alt='';thumb.width=72;thumb.height=72;thumb.loading='lazy';
     const info=document.createElement('div');info.className='cart-line-info';
     const name=document.createElement('strong');name.append(...productName(p.name));const unit=document.createElement('small');unit.textContent=money(p.price)+' cada uno';info.append(name,unit);
     const car=window.SM?.vehicle.get();
     if(car&&(car.brand||car.model)&&window.SMCompat){
       const result=window.SMCompat.assess(p,car);
       if(result){
         const status=document.createElement('small');status.className='sm2-badge sm2-badge-'+result.kind;
         status.textContent=result.text;status.title=result.hint;info.append(status);
       }
     }
     info.append(quantityControl(p));
     const right=document.createElement('div');right.className='line-total';const price=document.createElement('span');price.textContent=money(p.price*p.qty);
     const remove=document.createElement('button');remove.type='button';remove.className='remove-item';remove.textContent='Eliminar';remove.setAttribute('aria-label','Eliminar del carrito: '+p.name);
     remove.addEventListener('click',()=>{delete cart[p.id];saveCart();$('#cartClose')?.focus()});right.append(price,remove);
     row.append(thumb,info,right);root.append(row);
   }
   if(focused?.id)(root.querySelector(`[data-id="${CSS.escape(focused.id)}"] [data-delta="${focused.delta||1}"]:not(:disabled)`)||root.querySelector(`[data-id="${CSS.escape(focused.id)}"] button`)||$('#cartClose'))?.focus();
   const v=window.SM?.vehicle.get();
   if(lines.length&&v&&(v.brand||v.model)){
     const n=document.createElement('div');n.className='sm2-cart-notice';n.setAttribute('role','note');
     const t=document.createElement('p');t.textContent='Antes de pagar, confirma que estos productos sirvan para tu '+window.SM.vehicle.label(v)+'.';
     const a=document.createElement('a');a.target='_blank';a.rel='noopener noreferrer';a.textContent='Confirmar compatibilidad por WhatsApp';
     a.href=window.SM.wa.url('Hola Solucar Más. Antes de pagar quiero confirmar la compatibilidad de: '+lines.map(p=>p.name+' ('+p.id+') x'+p.qty).join(', ')+'. Mi vehículo: '+window.SM.vehicle.label(v,true)+'.');
     n.append(t,a);root.append(n);
   }
 }
 const checkout=$('#checkoutStart');if(checkout)checkout.disabled=!catalogReady||!lines.length||lines.length>8;
 document.dispatchEvent(new CustomEvent('sm:cart',{detail:{count}}));
}
let focusBeforeCart=null;
async function refreshCartChecks(){
 const items=cartLines().filter(p=>!p.quoteOnly);
 if(!window.SMCompat||!window.SM?.vehicle.get()||!items.length)return;
 const ids=items.map(p=>p.id).filter(id=>/^[a-z0-9-]{3,50}$/.test(id));
 if(!ids.length)return;
 try{
   const rows=await catalogRequest('sm_vehicle_applications?select=product_id,product_name,brand,model,year_from,year_to,engine,version,verdict,source,reference&enabled=eq.true&product_id=in.('+ids.join(',')+')');
   if(!Array.isArray(rows)||rows.length>=1000)throw Error('Datos incompletos');
   for(const p of items){
     const target=cartProducts.get(p.id);
     if(target?.name!==p.name)continue;
     target.applications=rows.filter(r=>r.product_id===p.id&&r.product_name===p.name);target.rulesError=false;
   }
 }catch{for(const p of items){const target=cartProducts.get(p.id);if(target)target.rulesError=true}}
 renderCart();
}
function openOverlay(type){if(type!=='cart')return;renderCart();refreshCartChecks();const backdrop=$('#dialogBackdrop'),panel=$('#cartPanel');if(!panel)return;focusBeforeCart=document.activeElement;backdrop.classList.add('open');document.body.style.overflow='hidden';panel.inert=false;panel.classList.add('open');panel.setAttribute('aria-hidden','false');$('#cartClose').focus()}
function closeOverlay(){const backdrop=$('#dialogBackdrop'),panel=$('#cartPanel');if(!panel||!panel.classList.contains('open'))return;backdrop.classList.remove('open');panel.classList.remove('open');panel.setAttribute('aria-hidden','true');panel.inert=true;document.body.style.overflow='';if(focusBeforeCart?.isConnected)focusBeforeCart.focus()}

/* Un enlace a una sección (index.html#cotizar) se mantiene en su lugar mientras el catálogo termina de cargar.
   Se suelta apenas la persona mueve la página. */
function keepAnchor(){
 const target=location.hash.length>1?document.getElementById(location.hash.slice(1)):null;if(!target||!window.ResizeObserver)return;
 const types=['wheel','touchstart','pointerdown','keydown'],hold=new ResizeObserver(()=>target.scrollIntoView({behavior:'instant',block:'start'}));
 const release=()=>{hold.disconnect();for(const t of types)removeEventListener(t,release)};
 hold.observe($('main')||document.body);for(const t of types)addEventListener(t,release,{passive:true});setTimeout(release,6000);
}

/* ---------- Cabecera, tema y pie (tolera páginas que no tengan todos los elementos) ---------- */
function setupUI(){
 const on=(sel,type,fn)=>$(sel)?.addEventListener(type,fn);
 const panel=$('#cartPanel');if(panel)panel.inert=true;
 document.querySelectorAll('[data-icon]').forEach(node=>{node.innerHTML=icon(node.dataset.icon)});
 let saved;try{saved=localStorage.getItem(SETTINGS.themeKey)}catch{}
 setTheme(saved||document.documentElement.dataset.theme||'light');
 on('#themeToggle','click',()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark',true));
 on('#cartOpen','click',()=>openOverlay('cart'));
 on('#accountOpen','click',()=>{window.location.href=$('#accountOpen').dataset.accountUrl||'cuenta.html'});
 on('#cartClose','click',closeOverlay);on('#dialogBackdrop','click',closeOverlay);
 document.addEventListener('keydown',e=>{if(e.key==='Escape')closeOverlay()});
 on('#checkoutStart','click',()=>{if(catalogReady&&cartLines().length&&cartLines().length<=8){window.SM?.track('checkout_start',{items:cartLines().length});window.location.assign('pago.html')}});
 on('#backTop','click',()=>window.scrollTo({top:0,behavior:reducedMotion()?'auto':'smooth'}));
 const meter=$('#scrollMeter'),top=$('#backTop');
 const progress=()=>{const max=document.documentElement.scrollHeight-innerHeight;if(meter)meter.style.transform='scaleX('+(max>0?Math.min(1,scrollY/max):0)+')';top?.classList.toggle('show',scrollY>900)};
 addEventListener('scroll',progress,{passive:true});progress();
 const year=$('#year');if(year)year.textContent=String(new Date().getFullYear());
 renderCart();keepAnchor();
}
function setTheme(mode,persist=false){document.documentElement.dataset.theme=mode==='dark'?'dark':'light';const b=$('#themeToggle');if(b){b.innerHTML=icon(mode==='dark'?'sun':'moon');b.setAttribute('aria-label',mode==='dark'?'Activar modo claro':'Activar modo oscuro');b.title=mode==='dark'?'Activar modo claro':'Activar modo oscuro'}if(persist){try{localStorage.setItem(SETTINGS.themeKey,mode)}catch{}}}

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
   if($('#quoteSaveVehicle')?.checked&&window.SM){
     const prior=window.SM.vehicle.get(),c=vData;
     const info=c?{brand:c.marca||'',model:c.modelo||'',year:/^\d{4}$/.test(String(c.anio))?c.anio:null,engine:c.motor||'',version:c.version||'',fuel:c.combustible||''}:prior?.plate===payload.patente?prior:{};
     window.SM.vehicle.set({...info,plate:payload.patente});
   }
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
/* La tienda, la vitrina de la portada, la ficha, el buscador, el comparador y los favoritos están en catalogo.js. */
function initializeApp(){
 setupUI();
 document.addEventListener('sm:vehicle',()=>{renderCart();if($('#cartPanel')?.classList.contains('open'))refreshCartChecks()});
 setupMailForms();
 if(typeof setupCatalogo==='function')setupCatalogo();
 setupQuoteHelpers();
 loadEditableCatalog();
}
// Los scripts usan «defer»: DOMContentLoaded se dispara cuando ya cargaron todos (incluido catalogo.js).
if(document.readyState==='complete')initializeApp();
else document.addEventListener('DOMContentLoaded',initializeApp,{once:true});
