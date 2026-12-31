/* SOLUCAR MÁS · Catálogo (rediseño 30-12-2026)
   Tarjetas, vitrina de la portada, tienda, ficha de producto, buscador, comparador y favoritos.
   Requiere app.js (carrito, precios y consultas al catálogo) y solucar-v2.js (mi vehículo, WhatsApp, favoritos).
   No inventa datos: precio, stock, foto y compatibilidad salen siempre del catálogo. */
'use strict';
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
/* Estado de compatibilidad (V3 fase 2). Cuatro estados, nunca deducidos por parecido de nombres:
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
 if(v&&(v.brand||v.model))return {kind:'unknown',level:'desconocida',text:'Por confirmar para tu '+[v.brand,v.model].filter(Boolean).join(' '),hint:'Aún no tenemos una ficha que confirme este producto para tu '+window.SM.vehicle.label(v)+'. Consúltanos y lo revisamos antes de que compres.'};
 return {kind:'neutral',level:'desconocida',text:'Compatibilidad por confirmar',hint:'Escribe tu patente o consúltanos antes de comprar.'};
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

/* ---------- Piezas comunes ---------- */
const mk=(tag,attrs={},...kids)=>{
 const n=document.createElement(tag);
 for(const [k,v] of Object.entries(attrs)){if(v==null||v===false)continue;if(k==='class')n.className=v;else if(k==='text')n.textContent=v;else if(k==='html')n.innerHTML=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else n.setAttribute(k,v===true?'':v)}
 n.append(...kids.filter(x=>x!=null&&x!==false));return n;
};
const ICO={
 heart:'<path d="M12 20s-7-4.4-9-9a4.8 4.8 0 0 1 9-3 4.8 4.8 0 0 1 9 3c-2 4.6-9 9-9 9Z"/>',
 compare:'<path d="M4 8h13m-3.5-3.5L17 8l-3.5 3.5M20 16H7m3.5-3.5L7 16l3.5 3.5"/>',
 car:'<path d="M5 16h14M3 16v-3l2-5a2 2 0 0 1 2-1h10a2 2 0 0 1 2 1l2 5v3"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
 ok:'<path d="m4.5 12.5 5 5 10-11"/>',warn:'<path d="M12 7v6M12 17v.01"/><circle cx="12" cy="12" r="9.5"/>',bad:'<path d="m6 6 12 12M18 6 6 18"/>'
};
const ico=(name,size=20)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[name]}</svg>`;
const productById=id=>productList.find(p=>p.id===id)||cartProducts.get(id)||knownProducts.get(id)||linkedQuotes.get(id);
const knownProducts=new Map(); // lo ya mostrado en esta página (vitrina, sugerencias, favoritos)
const remember=list=>{for(const p of list)knownProducts.set(p.id,p);return list};
function badge(s){
 const b=mk('span',{class:'sm2-badge sm2-badge-'+s.kind,title:s.hint||null,'data-compat':s.level||null});
 const i=s.kind==='ok'?'ok':s.kind==='bad'?'bad':s.kind==='warn'?'warn':null;
 if(i)b.innerHTML=ico(i,16);
 // En el teléfono la tarjeta muestra solo «Compatible según ficha»: el vehículo ya está a la vista arriba.
 const corte=s.level==='verificada'?s.text.indexOf(':'):-1;
 if(corte>0)b.append(mk('span',{},s.text.slice(0,corte),mk('span',{class:'etiqueta-resto',text:s.text.slice(corte)})));else b.append(s.text);
 return b;
}
const askWhatsApp=p=>{window.SM?.track('compatibility_request',{product_id:p.id});window.open(window.SM?window.SM.wa.url(compatMessage(p)):'https://wa.me/56922524480','_blank','noopener,noreferrer')};

/* Consulta única al catálogo (misma función pública de siempre). */
async function searchCatalog({q='',category='',offset=0,fit=null}={}){
 const r=await catalogRequest('rpc/sm_catalog_fitment_v3',{p_query:q,p_category:category,p_offset:offset,p_brand:fit?.brand||'',p_model:fit?.model||'',p_year:fit?.year||null,p_engine:fit?.engine||''});
 if(!Array.isArray(r?.items)||!Number.isSafeInteger(r.total))throw Error('Respuesta inválida');
 return r;
}
const vehicleFit=()=>{const v=window.SM?.vehicle.get();return v?.brand?{brand:v.brand,model:v.model||'',year:v.year||null,engine:v.engine||'',yearRaw:v.year?String(v.year):'',yearInvalid:false}:null};
const declare=(p,fit)=>p.quoteOnly?p:{...p,fitDeclared:fitmentLabel(fit),fitUnverified:fitmentUnverified(fit),fitMissing:fitMissing(fit)};
/* Marca qué productos tienen compatibilidad registrada para «mi vehículo» sin esconder los demás.
   Devuelve {map,total}: solo aparece lo que el servidor entregó al filtrar por ese vehículo. */
async function declaredFor(fit,{q='',category=''}={}){
 const r=await searchCatalog({q,category,fit});const map=new Map();
 for(const raw of r.items.filter(validCatalogItem)){const p=mapProduct(raw);if(!p.quoteOnly)map.set(p.id,declare(p,fit))}
 return {map,total:r.total};
}

/* ---------- Tarjeta de producto ----------
   Toda la tarjeta abre la ficha. Encima quedan solo las acciones que se usan al comprar:
   agregar (que se convierte en «− 1 +»), guardar y comparar. */
const tieneVistas=p=>!p.imagePath&&!p.quoteOnly&&/^(jet|motorlife)-/.test(p.id)&&!!window.SMIconos?.fotoLocal?.(p.id);
function vistasEnvase(p,box,photo,note){
 box.querySelector('.vistas-envase')?.remove();
 box.classList.toggle('con-vistas',tieneVistas(p));
 if(!tieneVistas(p))return;
 const grupo=mk('div',{class:'vistas-envase',role:'group','aria-label':'Vistas del producto'});
 const vistas=[['Frente','frente-'],['Ángulo','angulo-'],['Foto real','foto-']];
 function seleccionar(i){
   photo.classList.remove('ampliada');
   photo.onerror=i===2?null:()=>seleccionar(2);
   photo.src=vistas[i][1]+p.id+'.webp';
   photo.alt=p.name+' · '+vistas[i][0];
   note.textContent=i===2?'Fotografía original':'Ilustración referencial con IA';
   Array.from(grupo.children).forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
 }
 vistas.forEach(([text],i)=>grupo.append(mk('button',{type:'button',text,onclick:()=>seleccionar(i)})));
 box.append(grupo);seleccionar(0);
}
function productCell(p,level='h3'){
 const cell=mk('article',{class:'celda product-card','data-id':p.id});
 const photo=mk('div',{class:'celda-foto'});
 if(hasPhoto(p)){
   const img=mk('img',{src:tieneVistas(p)?'frente-'+p.id+'.webp':photoForProduct(p),alt:'',width:440,height:440,loading:'lazy',decoding:'async'});
   img.addEventListener('error',()=>{img.replaceWith(drawing(p));photo.querySelector('.celda-nota')?.remove()},{once:true});
   photo.append(img);if(!p.imagePath)photo.append(mk('span',{class:'celda-nota',text:tieneVistas(p)?'Ilustración IA':'Imagen referencial'}));
 }else photo.append(drawing(p));
 const av=availabilityText(p),st=compatState(p);
 const name=mk(level,{class:'celda-titulo'},mk('button',{type:'button',class:'celda-nombre',onclick:()=>openProduct(p.id)},...productName(p.name)));
 const state=mk('div',{class:'celda-estado'});
 if(av&&av.kind!=='ok')state.append(badge(av));
 if(st){
   if(st.kind==='neutral')state.append(mk('button',{type:'button',class:'celda-compat',html:ico('car',18)+'<span>Ver si me sirve</span>','aria-label':'Ver si me sirve: '+p.name,onclick:()=>openProduct(p.id,{focusVehicle:true})}));
   else state.append(badge(st));
 }
 const data=mk('div',{class:'celda-datos'},mk('p',{class:'celda-categoria',text:p.category}),name,p.oem?mk('p',{class:'celda-codigo',text:'OEM '+p.oem}):null,state);
 const foot=mk('div',{class:'celda-pie'},mk('strong',{class:'celda-precio'+(p.quoteOnly?' es-consulta':''),text:p.quoteOnly?'Precio a consultar':money(p.price)}),mk('div',{class:'celda-accion','data-accion':p.id}));
 cell.append(photo,data,foot);paintAction(foot.lastElementChild,p);
 if(window.SM&&!p.quoteOnly){
   const fav=mk('button',{type:'button',class:'celda-icono','data-fav':p.id,html:ico('heart'),onclick:()=>{const on=window.SM.favs.toggle(p);toast(on?'Guardado en favoritos':'Quitado de favoritos')}});
   const cmp=mk('button',{type:'button',class:'celda-icono','data-comparar':p.id,html:ico('compare'),onclick:()=>toggleCompare(p)});
   const tools=mk('div',{class:'celda-iconos'},fav,cmp);cell.append(tools);paintTools(tools);
 }
 return cell;
}
const drawing=p=>mk('span',{class:'celda-dibujo',html:window.SMIconos?window.SMIconos.svg(p.category,96):''},mk('span',{class:'celda-nota',text:p.quoteOnly?'A cotizar':'Imagen próximamente'}));
function paintAction(box,p){
 const soldOut=availabilityText(p)?.kind==='bad';
 if(p.quoteOnly||soldOut){if(!box.querySelector('.accion-cotizar'))box.replaceChildren(mk('a',{class:'button button-outline accion-cotizar',href:quoteHref(p),text:'Cotizar','aria-label':'Cotizar: '+p.name}));return}
 const had=box.contains(document.activeElement)?(document.activeElement.dataset.delta||'1'):null;
 if(cart[p.id])box.replaceChildren(quantityControl(p));
 else box.replaceChildren(mk('button',{type:'button',class:'button button-primary accion-agregar','data-delta':'1',text:'Agregar','aria-label':'Agregar al carrito: '+p.name,disabled:!catalogReady,onclick:e=>{const cell=e.currentTarget.closest('.celda,.ficha');cartProducts.set(p.id,p);if(addToCart(p.id))flyToCart(cell?.querySelector('.celda-foto img, .ficha-foto img'))}}));
 if(had)(box.querySelector(`[data-delta="${had}"]:not(:disabled)`)||box.querySelector('button'))?.focus({preventScroll:true});
}
function paintTools(root=document){
 const SM=window.SM;if(!SM)return;const p=id=>productById(id)?.name||'';
 for(const b of root.querySelectorAll('[data-fav]')){const on=SM.favs.has(b.dataset.fav);b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',(on?'Quitar de favoritos: ':'Guardar en favoritos: ')+p(b.dataset.fav));b.title=on?'Quitar de favoritos':'Guardar en favoritos'}
 for(const b of root.querySelectorAll('[data-comparar]')){const on=SM.compare.has(b.dataset.comparar);b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',(on?'Quitar de la comparación: ':'Comparar: ')+p(b.dataset.comparar));b.title=on?'Quitar de la comparación':'Comparar'}
}
/* La foto «viaja» al carrito: muestra dónde quedó lo que se agregó. */
function flyToCart(img){
 if(!img||reducedMotion()||!img.animate)return;
 const visible=n=>{const r=n?.getBoundingClientRect();return r&&r.width&&r.bottom>0&&r.top<innerHeight?r:null};
 const to=visible($('#cartOpen'))||visible(document.querySelector('.sm2-bottom-nav a[href="#carrito"]')),from=img.getBoundingClientRect();if(!to)return;
 const ghost=img.cloneNode();ghost.removeAttribute('id');ghost.className='vuela';Object.assign(ghost.style,{left:from.left+'px',top:from.top+'px',width:from.width+'px',height:from.height+'px'});
 (img.closest('dialog')||document.body).append(ghost);
 const dx=to.left+to.width/2-(from.left+from.width/2),dy=to.top+to.height/2-(from.top+from.height/2);
 ghost.animate([{transform:'none',opacity:.95},{transform:`translate(${dx*.45}px,${dy*.45-60}px) scale(.55)`,opacity:.9,offset:.5},{transform:`translate(${dx}px,${dy}px) scale(.08)`,opacity:.2}],{duration:620,easing:'cubic-bezier(.3,.1,.3,1)'}).finished.catch(()=>{}).then(()=>ghost.remove());
}
document.addEventListener('sm:cart',()=>{for(const box of document.querySelectorAll('[data-accion]')){const p=productById(box.dataset.accion);if(p)paintAction(box,p)}});
document.addEventListener('sm:favs',()=>{paintTools();paintFavCount()});
document.addEventListener('sm:compare',()=>paintTools());
/* Orden de entrada de las tarjetas (sitio.css, sección 21). Al volver a pintar la misma lista no se repite la animación. */
const stagger=(cells,again=false)=>{cells.forEach((c,i)=>{c.style.setProperty('--i',i);c.classList.toggle('sin-entrada',again)});return cells};
const skeletons=(grid,n)=>grid.replaceChildren(...Array.from({length:n},()=>mk('div',{class:'celda celda-espera','aria-hidden':'true',html:'<span></span><i></i><i></i><b></b>'})));

/* ---------- Ficha de producto (se abre encima, sin perder el lugar en el catálogo) ---------- */
let sheetProduct=null,sheetTitle='',packageRequest=null;
function openProduct(id,{focusVehicle=false}={}){
 const p=productById(id),dialog=$('#productDetail');if(!p)return;
 if(!dialog){location.href='tienda.html?producto='+encodeURIComponent(id);return}
 const SM=window.SM;sheetProduct=p;
 SM?.track('product_view',{product_id:p.id,category:p.category});SM?.wa.setContext('Consulta por el producto '+p.name+' (código '+p.id+').');
 $('#productDetailCategory').textContent=p.category;$('#productDetailTitle').replaceChildren(...productName(p.name));
 $('#productDetailCode').textContent=p.oem?'Código OEM '+p.oem+'. Código de catálogo '+p.id+'.':'Código de catálogo '+p.id+'. No equivale a un código OEM.';
 $('#productDetailDescription').textContent=p.details||'Este producto aún no tiene una descripción detallada. Consúltanos sus características antes de comprar.';
 const price=$('#productDetailPrice');price.textContent=p.quoteOnly?'Precio a consultar':money(p.price);price.classList.toggle('es-consulta',p.quoteOnly);
 const photo=$('#productDetailPhoto'),box=photo.parentElement,note=$('#productDetailNote');
 photo.classList.remove('ampliada');box.classList.toggle('sin-foto',!hasPhoto(p));photo.src=photoForProduct(p);photo.alt=hasPhoto(p)?'Imagen de '+p.name:'';
 photo.onclick=hasPhoto(p)?()=>photo.classList.toggle('ampliada'):null;photo.title=hasPhoto(p)?'Toca para ampliar':'';
 note.textContent=hasPhoto(p)?'Imagen referencial':p.quoteOnly?'A cotizar':'Imagen próximamente';note.hidden=!!p.imagePath&&!p.quoteOnly;
 vistasEnvase(p,box,photo,note);
 const action=$('#productDetailAction');action.dataset.accion=p.id;action.replaceChildren();paintAction(action,p);
 $('#productDetailQuote').href=quoteHref(p);const compat=$('#productDetailCompat');compat.hidden=!!p.quoteOnly;compat.onclick=()=>askWhatsApp(sheetProduct);
 $('#productDetailWhatsapp').href=SM?SM.wa.url(SM.wa.message('Consulta por '+p.name+' (código '+p.id+').')):'https://wa.me/56922524480';
 const fav=$('#productDetailFav'),cmp=$('#productDetailCompare');fav.hidden=cmp.hidden=!!p.quoteOnly;
 const paint=()=>{const on=SM?.favs.has(p.id),c=SM?.compare.has(p.id);fav.setAttribute('aria-pressed',String(!!on));fav.textContent=on?'Guardado en favoritos':'Guardar en favoritos';cmp.setAttribute('aria-pressed',String(!!c));cmp.textContent=c?'Quitar de la comparación':'Comparar'};
 paint();fav.onclick=()=>{SM.favs.toggle(p);paint()};cmp.onclick=()=>{toggleCompare(p);paint()};
 $('#productDetailShare').onclick=()=>shareProduct(p);
 paintSheetState();showPackage(p);productLinkedData(p);
 if(document.body.dataset.page==='store'){const u=new URL(location.href);u.searchParams.set('producto',p.id);history.replaceState(null,'',u.pathname+u.search+u.hash)}
 if(!dialog.open){sheetTitle=document.title;dialog.showModal()}
 document.title=p.name+' | Solucar Más';dialog.scrollTop=0;$('.ficha-datos')?.scrollTo?.(0,0);
 if(focusVehicle)setTimeout(()=>($('#productDetailVehicle input')||$('#productDetailVehicle button'))?.focus(),60);
}
/* ¿Sirve para mi vehículo? Con la patente revisamos si el producto tiene compatibilidad registrada. */
function paintSheetState(){
 const p=sheetProduct,box=$('#productDetailStatus'),veh=$('#productDetailVehicle');if(!p||!box)return;
 const st=compatState(p),av=availabilityText(p),SM=window.SM;box.replaceChildren();veh.replaceChildren();veh.hidden=!!p.quoteOnly;
 if(av)box.append(badge(av));if(p.quoteOnly||!st)return;
 const v=SM?.vehicle.get();
 if(v&&(v.brand||v.model)){
   veh.append(mk('div',{class:'ficha-vehiculo-fila'},SM.plateTag(v),mk('strong',{text:SM.vehicle.label(v)}),mk('button',{type:'button',class:'enlace',text:'Cambiar',onclick:()=>SM.openVehicle()})),badge(st),mk('p',{text:st.hint}));
   if(!p.fitDeclared&&!p.fitStatus&&v.brand&&p.checkedFor!==SM.vehicle.label(v))checkSheet(p,v);
 }else{
   veh.append(mk('strong',{text:'¿Sirve para tu vehículo?'}),SM?SM.plateForm({id:'fichaPatente',button:'Revisar',quiet:true,source:'ficha',onDone:()=>paintSheetState()}):null,mk('p',{text:v?.plate?'Guardamos tu patente, pero no pudimos identificar el vehículo. Consúltanos y lo revisamos.':'Compatibilidad por confirmar. Escribe tu patente y revisamos si tenemos el dato registrado.'}));
 }
}
async function checkSheet(p,v){
 const fit=vehicleFit();if(!fit)return;p.checkedFor=window.SM.vehicle.label(v);
 try{
   const {map}=await declaredFor(fit,{q:p.name.slice(0,100),category:p.category});
   const hit=map.get(p.id);if(!hit||sheetProduct?.id!==p.id)return;
   sheetProduct={...p,fitDeclared:hit.fitDeclared,fitMissing:hit.fitMissing,fitUnverified:hit.fitUnverified,fitStatus:hit.fitStatus};paintSheetState();
 }catch{ /* sin respuesta: se mantiene «por confirmar» */ }
}
async function showPackage(p){
 const box=$('#productPackage');if(!box)return;packageRequest?.abort();box.hidden=true;box.replaceChildren();
 const cfg=catalogConfig();if(p.quoteOnly||!cfg.url||!cfg.publishableKey)return;
 const ctl=packageRequest=new AbortController(),timer=setTimeout(()=>ctl.abort(),6000);
 try{
   const response=await fetch(cfg.url.replace(/\/$/,'')+'/functions/v1/webpay?accion=embalaje&producto='+encodeURIComponent(p.id),{headers:{apikey:cfg.publishableKey},signal:ctl.signal,cache:'no-store'});
   if(!response.ok)return;const d=await response.json();if(ctl.signal.aborted||!d.ok)return;
   const number=n=>Number(n).toLocaleString('es-CL',{maximumFractionDigits:3});
   box.append(mk('span',{text:d.verified?'Medidas verificadas del paquete':'Medidas referenciales del paquete'}),mk('strong',{text:[d.length,d.width,d.height].map(number).join(' × ')+' cm, '+number(d.kg)+' kg'}),mk('small',{text:'Largo × ancho × alto'+(d.size?'. Blue Express talla '+d.size:'')}));box.hidden=false;
 }catch{ /* La ficha se puede abrir aunque no haya medidas. */ }finally{clearTimeout(timer)}
}
async function shareProduct(p){
 const url=new URL('tienda.html',location.href);url.searchParams.set('producto',p.id);
 try{if(navigator.share){await navigator.share({title:p.name+' | Solucar Más',url:url.href});return}await navigator.clipboard.writeText(url.href);toast('Enlace del producto copiado')}
 catch(e){if(e?.name!=='AbortError')window.prompt('Copia el enlace del producto:',url.href)}
}
/* Datos estructurados del producto abierto (precio y disponibilidad solo si son reales). */
function productLinkedData(p){
 document.getElementById('smProductLd')?.remove();if(p.quoteOnly)return;
 const img=new URL(photoForProduct(p),location.href).href,offer={'@type':'Offer',priceCurrency:'CLP',price:p.price,url:'https://solucarmas.cl/tienda.html?producto='+encodeURIComponent(p.id)};
 if(Number.isInteger(p.stock))offer.availability=p.stock>0?'https://schema.org/InStock':'https://schema.org/OutOfStock';
 const ld=mk('script',{type:'application/ld+json',id:'smProductLd'});ld.textContent=JSON.stringify({'@context':'https://schema.org','@type':'Product',name:p.name,sku:p.id,category:p.category,description:p.details||undefined,image:img.startsWith('data:')?undefined:img,mpn:p.oem||undefined,offers:offer});document.head.append(ld);
}
function setupSheet(){
 const dialog=$('#productDetail');if(!dialog)return;
 $('#productDetailClose').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
 dialog.addEventListener('close',()=>{
   packageRequest?.abort();window.SM?.wa.setContext('');if(sheetTitle)document.title=sheetTitle;document.getElementById('smProductLd')?.remove();sheetProduct=null;
   if(document.body.dataset.page==='store'){const u=new URL(location.href);if(u.searchParams.has('producto')){u.searchParams.delete('producto');history.replaceState(null,'',u.pathname+u.search+u.hash)}}
 });
 document.addEventListener('sm:vehicle',()=>{if(sheetProduct){const p=productById(sheetProduct.id);if(p)sheetProduct={...p,checkedFor:null};paintSheetState()}});
}

/* ---------- Vitrina de la portada: la categoría cambia los productos sin salir de la página ---------- */
const SHOWCASE_SIZE=12;
function setupShowcase(){
 const grid=$('#homeFeatured'),rail=$('#homeCategories');if(!grid||!rail)return;
 const count=$('#homeCount'),more=$('#homeMore'),cache=new Map();let current='',serial=0;
 const mark=()=>rail.querySelectorAll('button[data-category]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.category===current)));
 const rank=p=>p.quoteOnly?2:hasPhoto(p)?0:1; // primero lo que tiene precio y foto; se respeta el orden del catálogo
 skeletons(grid,SHOWCASE_SIZE);
 function paint(r,category,declared){
   const items=remember(r.items.filter(validCatalogItem).map(mapProduct).map(p=>declared?.map.get(p.id)||p));
   const shown=items.map((p,i)=>[rank(p),i,p]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).slice(0,SHOWCASE_SIZE).map(x=>x[2]);
   productList=items;for(const p of items)if(!p.quoteOnly&&cart[p.id])cartProducts.set(p.id,p);
   grid.replaceChildren(...stagger(shown.map(p=>productCell(p)),!!declared));grid.setAttribute('aria-busy','false');
   const total=r.total.toLocaleString('es-CL'),plural=r.total===1?' producto':' productos';
   count.textContent=total+plural+(category?' en '+category:'');
   more.href='tienda.html'+(category?'?categoria='+encodeURIComponent(category):'');
   more.textContent=r.total>shown.length?'Ver los '+total+plural+(category?' de '+category:''):'Abrir el catálogo completo';
   if(!shown.length)grid.replaceChildren(mk('p',{class:'grilla-aviso',text:'Todavía no hay productos publicados en esta categoría. Escríbenos y lo buscamos por ti.'}));
 }
 async function show(category){
   const my=++serial;current=category;mark();grid.setAttribute('aria-busy','true');
   try{
     let r=cache.get(category);
     if(!r){grid.classList.add('cambiando');r=await searchCatalog({category});cache.set(category,r)}
     if(my!==serial)return;grid.classList.remove('cambiando');paint(r,category);
     const fit=vehicleFit();if(!fit||!r.total)return;
     const declared=await declaredFor(fit,{category});if(my===serial&&declared.map.size)paint(r,category,declared);
   }catch(e){if(my!==serial)return;console.warn('Vitrina:',e);grid.classList.remove('cambiando');failed(()=>show(category))}
 }
 function failed(retry){
   grid.setAttribute('aria-busy','false');count.textContent='No pudimos cargar los productos';
   grid.replaceChildren(mk('div',{class:'grilla-aviso'},mk('p',{text:'El catálogo no responde en este momento. Puedes reintentar o pedirnos el repuesto directamente.'}),mk('div',{class:'sm2-actions'},mk('button',{type:'button',class:'button button-primary',text:'Reintentar',onclick:retry}),mk('a',{class:'button button-outline',href:'#cotizar',text:'Cotizar por patente'}))));
 }
 rail.addEventListener('click',e=>{const b=e.target.closest('button[data-category]');if(!b||b.dataset.category===current)return;window.SM?.track('filter_category',{category:b.dataset.category,source:'home'});b.scrollIntoView({block:'nearest',inline:'center',behavior:reducedMotion()?'auto':'smooth'});show(b.dataset.category)});
 document.addEventListener('sm:vehicle',()=>{if(catalogReady)show(current)});
 document.addEventListener('sm:catalog',e=>{if(!e.detail.ready)failed(()=>loadEditableCatalog())});
 repaintStore=()=>show(current);
}

/* ---------- Páginas por sistema (repuestos-*.html): productos reales de sus categorías ----------
   Las categorías se reconocen por su dibujo (iconos-repuestos.js), así sirven aunque cambien de nombre en el catálogo.
   Si ninguna calza, se busca por el nombre de la pieza. */
function setupSystemShelf(){
 const grid=$('#sistemaProductos');if(!grid)return;
 const count=$('#sistemaCuenta'),more=$('#sistemaMas'),wanted=grid.dataset.iconos.split(' '),query=grid.dataset.buscar;let serial=0;
 skeletons(grid,8);
 async function load(){
   const my=++serial;grid.setAttribute('aria-busy','true');
   try{
     const names=await loadCategories().catch(()=>[]);
     const mine=wanted.flatMap(k=>names.filter(n=>window.SMIconos?.clave(n)===k)).slice(0,4);
     let sets=(await Promise.all(mine.map(category=>searchCatalog({category}).then(r=>({r,category}))))).filter(x=>x.r.total);
     let href=sets.length===1?'tienda.html?categoria='+encodeURIComponent(sets[0].category):'tienda.html?q='+encodeURIComponent(query);
     if(!sets.length)sets=[{r:await searchCatalog({q:query}),category:''}];
     if(my!==serial)return;
     const fit=vehicleFit(),known=fit?await declaredFor(fit,sets.length===1&&sets[0].category?{category:sets[0].category}:{q:''}).catch(()=>null):null;if(my!==serial)return;
     const lists=sets.map(({r})=>r.items.filter(validCatalogItem).map(mapProduct).map(p=>known?.map.get(p.id)||p).sort((a,b)=>(a.quoteOnly?1:0)-(b.quoteOnly?1:0)));
     const mixed=[];for(let i=0;mixed.length<SHOWCASE_SIZE&&lists.some(l=>l[i]);i++)for(const l of lists)if(l[i]&&mixed.length<SHOWCASE_SIZE&&!mixed.some(p=>p.id===l[i].id))mixed.push(l[i]);
     const total=sets.reduce((n,{r})=>n+r.total,0);productList=remember(mixed);for(const p of mixed)if(!p.quoteOnly&&cart[p.id])cartProducts.set(p.id,p);
     grid.setAttribute('aria-busy','false');
     if(!mixed.length){count.textContent='';more.href='index.html#cotizar';more.textContent='Pedir este repuesto';grid.replaceChildren(mk('p',{class:'grilla-aviso',text:'Todavía no hay productos publicados de este sistema. Escríbenos y lo buscamos por ti.'}));return}
     grid.replaceChildren(...stagger(mixed.map(p=>productCell(p))));
     count.textContent=total.toLocaleString('es-CL')+(total===1?' producto':' productos');more.href=href;more.textContent=sets.length===1&&total>mixed.length?'Ver los '+total.toLocaleString('es-CL')+' en el catálogo':'Ver más en el catálogo';
   }catch(e){if(my!==serial)return;console.warn('Productos del sistema:',e);failed()}
 }
 function failed(){
   grid.setAttribute('aria-busy','false');count.textContent='No pudimos cargar los productos';
   grid.replaceChildren(mk('div',{class:'grilla-aviso'},mk('p',{text:'El catálogo no responde en este momento. Puedes reintentar o pedirnos el repuesto directamente.'}),mk('div',{class:'sm2-actions'},mk('button',{type:'button',class:'button button-primary',text:'Reintentar',onclick:()=>loadEditableCatalog()}),mk('a',{class:'button button-outline',href:'index.html#cotizar',text:'Cotizar por patente'}))));
 }
 document.addEventListener('sm:vehicle',()=>{if(catalogReady)load()});
 document.addEventListener('sm:catalog',e=>{if(!e.detail.ready)failed()});
 repaintStore=load;
}

/* ---------- Tienda ---------- */
const FIT_FIELDS=['#fitBrand','#fitModel','#fitYear','#fitEngine'];
function setupStore(){
 const grid=$('#productsGrid');if(!grid)return;
 const SM=window.SM,params=new URLSearchParams(location.search);
 let category=params.get('categoria')||'',requested=params.get('producto'),linkOpened=false,page=0,serial=0,debounce,usedQuery='';
 const search=$('#storeSearch'),next=$('#catalogNext'),moreBox=$('#catalogMoreBox'),sortSel=$('#sortSelect'),notice=$('#searchNotice'),count=$('#catalogCount'),empty=$('#noResults'),title=$('#catalogHeading'),rail=$('#productFilters');
 const fitOnly=$('#fitOnly'),fitRow=$('#fitOnlyRow'),fitText=$('#fitOnlyText');
 if(params.get('q'))search.value=params.get('q').slice(0,100);
 const clearFit=()=>{for(const id of FIT_FIELDS)$(id).value='';fitOnly.checked=false;fitYearFeedback()};
 const markCategory=()=>rail.querySelectorAll('button[data-category]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.category===category)));
 function sorted(list){
   const mode=sortSel.value;
   if(mode==='precio-asc')return [...list].sort((a,b)=>(a.quoteOnly?Infinity:a.price)-(b.quoteOnly?Infinity:b.price));
   if(mode==='precio-desc')return [...list].sort((a,b)=>(b.quoteOnly?-1:b.price)-(a.quoteOnly?-1:a.price));
   return list;
 }
 function draw(from=0){
   const list=sorted(productList);
   if(from&&sortSel.value==='relevancia')grid.append(...stagger(list.slice(from).map(p=>productCell(p,'h2'))));
   else grid.replaceChildren(...stagger(list.map(p=>productCell(p,'h2'))));
   grid.setAttribute('aria-busy','false');
   const q=search.value.trim();title.textContent=category||(q?'Resultados de búsqueda':'Catálogo');
   count.textContent=(catalogTotal===1?'1 producto':catalogTotal.toLocaleString('es-CL')+' productos')+(usedQuery?' para «'+usedQuery+'»':'');
   const seen=Math.min(catalogTotal,(page+1)*PAGE_SIZE);moreBox.hidden=seen>=catalogTotal;
   $('#catalogPage').textContent='Viste '+seen.toLocaleString('es-CL')+' de '+catalogTotal.toLocaleString('es-CL')+' productos';
   $('#catalogBar').style.transform='scaleX('+(catalogTotal?seen/catalogTotal:1)+')';
   $('#sortNote').hidden=sortSel.value==='relevancia'||seen>=catalogTotal;
   empty.hidden=productList.length>0;if(!productList.length)emptyState();
   if(!linkOpened&&requested){linkOpened=true;if(productById(requested))openProduct(requested);else toast('El producto compartido ya no está disponible')}
 }
 function emptyState(){
   const q=search.value.trim(),u=new URL('index.html',location.href);if(q)u.searchParams.set('repuesto',q.slice(0,120));u.hash='cotizar';
   const wa=SM?SM.wa.url(SM.wa.message(q?'Busco este repuesto y no lo encontré en la tienda: '+q+'.':'No encontré el repuesto que busco en la tienda.')):'https://wa.me/56922524480';
   empty.replaceChildren(mk('h2',{text:q?`No encontramos «${q}» en el catálogo`:'No hay productos con estos filtros'}),
     mk('p',{text:'Podemos buscarlo por ti. Envíanos lo que necesitas y te respondemos con disponibilidad y precio, una vez que lo confirmemos con nuestros proveedores.'}),
     mk('div',{class:'sm2-actions'},mk('a',{class:'button button-primary',href:u.href,text:'Solicitar este repuesto',onclick:()=>SM?.track('part_request_start',{source:'no_results'})}),mk('a',{class:'button button-outline',href:wa,target:'_blank',rel:'noopener noreferrer',text:'Preguntar por WhatsApp'}),
       (q||category||fitmentActive())?mk('button',{type:'button',class:'button button-outline',text:'Ver todo el catálogo',onclick:clearAll}):null));
 }
 function paintChips(){
   const box=$('#activeFilters'),chips=[];
   if(search.value.trim())chips.push(['Búsqueda: '+search.value.trim(),()=>{search.value=''}]);
   if(category)chips.push(['Categoría: '+category,()=>{category='';markCategory()}]);
   if(fitmentActive())chips.push(['Vehículo: '+(fitmentLabel()||'sin datos válidos')+(fitCriteria().yearInvalid?' (año no verificado)':''),clearFit]);
   box.replaceChildren(...chips.map(([text,fn])=>mk('button',{type:'button',html:'<span></span>'+ico('bad',16),'aria-label':'Quitar filtro '+text,onclick:()=>{fn();load()}})));
   [...box.children].forEach((b,i)=>{b.firstElementChild.textContent=chips[i][0]});
   if(chips.length>1)box.append(mk('button',{type:'button',class:'enlace',text:'Limpiar todo',onclick:clearAll}));box.hidden=!chips.length;
 }
 function clearAll(){search.value='';category='';clearFit();markCategory();load()}
 const say=(text,...extra)=>{notice.replaceChildren(text,...extra);notice.hidden=false};
 async function load(append=false){
   if(!catalogReady)return;const my=++serial;clearTimeout(debounce);
   if(append){page++;next.disabled=true;next.textContent='Cargando…'}else{page=0;notice.hidden=true;empty.hidden=true;moreBox.hidden=true;fitRow.hidden=!fitOnly.checked;grid.setAttribute('aria-busy','true');skeletons(grid,8);count.textContent='Buscando…';paintChips();fitYearFeedback()}
   const raw=search.value.trim();let fit=fitmentActive()?fitCriteria():null,q=append?usedQuery:raw;
   const live=()=>my===serial;
   try{
     let r=await searchCatalog({q,category,offset:page*PAGE_SIZE,fit});if(!live())return;
     if(!append&&!r.total){
       // Nunca un callejón sin salida: 1) sinónimos y errores de tipeo, 2) sin filtro de vehículo, 3) en todas las categorías.
       const similar=raw&&SM?SM.searchCandidates(raw).slice(1):[];
       const firstHit=async(terms,where)=>{for(const alt of terms){const x=await searchCatalog({...where,q:alt});if(!live())return null;if(x.total)return {x,alt}}return null};
       if(similar.length){const hit=await firstHit(similar,{category,fit});if(!live())return;if(hit){r=hit.x;q=hit.alt;say(`No encontramos «${raw}». Mostramos resultados para «${q}».`)}}
       if(!r.total&&fit){const label=fitmentLabel(fit),hit=await firstHit([raw,...similar],{category});if(!live())return;if(hit){r=hit.x;q=hit.alt;fit=null;clearFit();paintChips();fitRow.hidden=true;
         say('Aún no tenemos compatibilidad registrada para '+(label||'ese vehículo')+(raw||category?' en esta búsqueda':'')+'. Te mostramos los productos disponibles: consúltanos antes de comprar. ',mk('a',{href:'index.html#cotizar',text:'Cotizar con mi patente'}))}}
       if(!r.total&&category&&raw){const was=category,hit=await firstHit([raw,...similar],{category:''});if(!live())return;if(hit){r=hit.x;q=hit.alt;category='';markCategory();paintChips();say(`No hay resultados para «${raw}» en ${was}. Mostramos los de todo el catálogo.`)}}
     }
     const from=append?productList.length:0,seen=new Set(append?productList.map(p=>p.id):[]);
     const items=remember(r.items.filter(validCatalogItem).map(mapProduct).map(p=>fit&&fitmentLabel(fit)?declare(p,fit):p).filter(p=>!seen.has(p.id)));
     catalogTotal=r.total;usedQuery=q;productList=append?[...productList,...items]:items;
     for(const p of productList)if(!p.quoteOnly&&cart[p.id])cartProducts.set(p.id,p);
     draw(from);if(append)grid.children[from]?.querySelector('.celda-nombre')?.focus({preventScroll:true});
     if(raw&&!append){SM?.track(catalogTotal?'search':'search_no_results',{query_length:raw.length,results:catalogTotal});if(catalogTotal)SM?.history.add(raw)}
     const u=new URL(location.href);raw?u.searchParams.set('q',raw):u.searchParams.delete('q');category?u.searchParams.set('categoria',category):u.searchParams.delete('categoria');if(!fitOnly.checked)u.searchParams.delete('vehiculo');history.replaceState(null,'',u.pathname+u.search+u.hash);
     if(!fit)await markVehicle(my,q);
   }catch(e){if(!live())return;console.warn(e);
     if(append){page--;toast('No pudimos cargar más productos. Intenta de nuevo.')}
     else failed(()=>load());
   }finally{if(live()){next.disabled=false;next.textContent='Ver más productos'}}
 }
 /* Con «mi vehículo» guardado, señala qué productos tienen compatibilidad registrada y ofrece ver solo esos. */
 async function markVehicle(my,q){
   const fit=vehicleFit();if(!fit||!productList.length)return;
   try{
     const {map,total}=await declaredFor(fit,{q,category});if(my!==serial||!total)return;
     productList=remember(productList.map(p=>map.get(p.id)||p));for(const p of map.values())if(!productList.some(x=>x.id===p.id))knownProducts.set(p.id,p);
     for(const cell of grid.querySelectorAll('.celda[data-id]'))if(map.has(cell.dataset.id))cell.replaceWith(...stagger([productCell(productById(cell.dataset.id),'h2')],true));
     fitText.textContent=total===1?'Ver solo el compatible según ficha':'Ver solo los '+total.toLocaleString('es-CL')+' compatibles según ficha';fitRow.hidden=false;
   }catch(e){console.warn('Compatibilidad:',e)}
 }
 function failed(retry){
   count.textContent='No pudimos cargar el catálogo';grid.setAttribute('aria-busy','false');moreBox.hidden=true;
   grid.replaceChildren(mk('div',{class:'grilla-aviso'},mk('p',{text:'No pudimos cargar los productos. Revisa tu conexión e intenta nuevamente.'}),mk('div',{class:'sm2-actions'},mk('button',{type:'button',class:'button button-primary',text:'Reintentar',onclick:retry}),mk('a',{class:'button button-outline',href:'index.html#cotizar',text:'Cotizar por patente'}))));
 }
 rail.addEventListener('click',e=>{const b=e.target.closest('button[data-category]');if(!b)return;category=b.dataset.category;markCategory();SM?.track('filter_category',{category});b.scrollIntoView({block:'nearest',inline:'center',behavior:reducedMotion()?'auto':'smooth'});load()});
 new MutationObserver(markCategory).observe(rail,{childList:true});
 next.addEventListener('click',()=>load(true));
 search.addEventListener('input',()=>{clearTimeout(debounce);++serial;debounce=setTimeout(()=>load(),320)});
 search.form?.addEventListener('submit',e=>{e.preventDefault();load();if(matchMedia('(max-width:999px)').matches)search.blur()});
 sortSel.addEventListener('change',()=>{SM?.track('sort',{mode:sortSel.value});draw()});
 $('#fitYear').setAttribute('max',String(FIT_YEAR_MAX));$('#fitYear').addEventListener('input',fitYearFeedback);
 for(const id of FIT_FIELDS)$(id).addEventListener('change',()=>{fitYearFeedback();SM?.track('filter_vehicle',{});load()});
 $('#fitClear').addEventListener('click',()=>{clearFit();load()});
 function syncFit(){const v=SM?.vehicle.get();fitOnly.disabled=!v?.brand;if(fitOnly.checked&&v){$('#fitBrand').value=v.brand||'';$('#fitModel').value=v.model||'';$('#fitYear').value=v.year||'';$('#fitEngine').value=v.engine||'';fitYearFeedback()}}
 fitOnly.addEventListener('change',()=>{if(fitOnly.checked)syncFit();else clearFit();load()});
 document.addEventListener('sm:vehicle',()=>{const v=SM.vehicle.get();if(!v?.brand&&fitOnly.checked)clearFit();syncFit();if(catalogReady)load()});
 document.addEventListener('sm:catalog',e=>{if(!e.detail.ready)failed(()=>loadEditableCatalog())});
 if(params.get('vehiculo')==='1'&&SM?.vehicle.get()?.brand)fitOnly.checked=true; // «Ver repuestos para mi vehículo»
 syncFit();skeletons(grid,8);
 setupSuggestions(search,{onPick:q=>{search.value=q;load()},onCategory:c=>{category=c;search.value='';markCategory();load()}});
 if(location.hash==='#buscar')setTimeout(()=>search.focus(),300);
 repaintStore=()=>load();
}

/* ---------- Buscador con sugerencias (combobox accesible) ----------
   Entiende nombres, errores de tipeo, códigos y patentes. En la tienda filtra la lista; en el resto muestra productos en vivo. */
function setupSuggestions(input,{onPick,onCategory,live}){
 const SM=window.SM;if(!input||!SM)return;
 const wrap=input.closest('form')||input.parentElement,list=mk('ul',{class:'sm2-suggest',id:input.id+'Suggest',role:'listbox','aria-label':'Sugerencias',hidden:true});wrap.append(list);
 for(const [k,v] of [['role','combobox'],['aria-autocomplete','list'],['aria-controls',list.id],['aria-expanded','false']])input.setAttribute(k,v);
 let items=[],active=-1,liveSerial=0,cats=[];
 const close=()=>{list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');active=-1};
 function render(groups){
   list.replaceChildren();items=[];
   for(const g of groups){
     if(!g.items.length)continue;
     const head=mk('li',{class:'sm2-suggest-head',role:'presentation',text:g.title});
     if(g.clear)head.append(mk('button',{type:'button',tabindex:'-1',text:'Borrar',onmousedown:e=>{e.preventDefault();SM.history.clear();update()}}));list.append(head);
     for(const it of g.items){
       const li=mk('li',{id:list.id+'-'+items.length,role:'option',class:'sm2-suggest-item','aria-selected':'false',onmousedown:e=>{e.preventDefault();pick(it)}});
       if(it.img)li.append(mk('img',{src:it.img,alt:'',width:44,height:44}));else if(it.icon&&window.SMIconos)li.append(mk('span',{class:'sug-ico',html:window.SMIconos.svg(it.icon,30)}));
       li.append(mk('span',{text:it.label}));if(it.meta)li.append(mk('small',{text:it.meta}));list.append(li);items.push(it);
     }
   }
   const show=items.length>0&&document.activeElement===input;list.hidden=!show;input.setAttribute('aria-expanded',String(show));active=-1;
 }
 function pick(it){close();if(it.plate){usePlate(it.plate);return}if(it.id){input.blur();SM.history.add(input.value.trim());openProduct(it.id);return}if(it.href){location.href=it.href;return}if(it.category)onCategory(it.category);else{SM.history.add(it.value);onPick(it.value)}}
 async function usePlate(p){input.value='';toast('Identificando el vehículo de la patente '+SM.plate.pretty(p)+'…');const r=await SM.identify(p);
   if(r.found)location.href='tienda.html?vehiculo=1';else SM.openVehicle({note:r.message})}
 const plateOf=q=>{const p=SM.plate.normalize(q);return /^[a-z0-9 .\-·]{6,9}$/i.test(q)&&['nueva','antigua'].includes(SM.plate.kind(p))?p:''};
 async function update(){
   const q=input.value.trim(),nq=SM.deaccent(q).toLowerCase(),groups=[];
   if(!cats.length)cats=categoryNames;
   if(!q){groups.push({title:'Búsquedas recientes',clear:true,items:SM.history.list().slice(0,5).map(v=>({label:v,value:v}))},{title:'Categorías',items:cats.slice(0,8).map(c=>({label:c,category:c,icon:c}))});render(groups);return}
   const p=plateOf(q);if(p)groups.push({title:'¿Es una patente?',items:[{label:'Usar '+SM.plate.pretty(p)+' como mi vehículo',plate:p,icon:'carroceria'}]});
   if(!p)groups.push({title:'Sugerencias',items:SM.searchCandidates(q).slice(1).filter(a=>SM.isTerm(a)&&a!==nq).slice(0,2).map(a=>({label:a,value:a,meta:'Término relacionado',icon:a}))});
   groups.push({title:'Categorías',items:cats.filter(c=>SM.deaccent(c).toLowerCase().includes(nq.slice(0,4))).slice(0,3).map(c=>({label:c,category:c,icon:c}))});
   groups.push({title:'Recientes',items:SM.history.list().filter(h=>SM.deaccent(h).toLowerCase().includes(nq)&&h.toLowerCase()!==q.toLowerCase()).slice(0,2).map(v=>({label:v,value:v}))});
   render(groups);
   if(!live||q.length<2)return;const my=++liveSerial,fresh=()=>my===liveSerial&&input.value.trim()===q;
   try{
     let r=await searchCatalog({q});if(!fresh())return;
     if(!r.items.length)for(const a of SM.searchCandidates(q).slice(1)){r=await searchCatalog({q:a});if(!fresh())return;if(r.items.length)break}
     const prods=remember(r.items.filter(validCatalogItem).map(mapProduct)).slice(0,5).map(x=>({label:x.name,meta:x.quoteOnly?'A cotizar':money(x.price),img:photoForProduct(x),id:x.id}));
     const ask=new URL('index.html',location.href);ask.searchParams.set('repuesto',q.slice(0,120));ask.hash='cotizar';
     if(prods.length)render([...groups.filter(g=>g.title!=='Sugerencias'&&g.title!=='Categorías'&&g.title!=='Recientes'),{title:'Productos',items:[...prods,...(r.total>5?[{label:'Ver los '+r.total.toLocaleString('es-CL')+' resultados',value:q,icon:'*'}]:[])]},...groups.filter(g=>g.title==='Categorías')]);
     else if(!p)render([{title:'Sin coincidencias en el catálogo',items:[{label:'Pedir «'+q.slice(0,40)+'» por cotización',href:ask.href,icon:'caja'}]},...groups]);
   }catch{ /* sin conexión: quedan las sugerencias locales */ }
 }
 let timer;input.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(update,live?220:60)});
 input.addEventListener('focus',()=>{loadCategories().then(c=>{cats=c;if(document.activeElement===input&&!input.value.trim())update()}).catch(()=>{});update()});
 input.addEventListener('blur',()=>setTimeout(close,120));
 input.addEventListener('keydown',e=>{
   if(e.key==='Escape'){if(!list.hidden){e.stopPropagation();close()}return}
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){
     if(list.hidden||!items.length)return;e.preventDefault();active=(active+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;
     list.querySelectorAll('[role=option]').forEach((li,i)=>{li.setAttribute('aria-selected',String(i===active));if(i===active)li.scrollIntoView({block:'nearest'})});input.setAttribute('aria-activedescendant',list.id+'-'+active);return;
   }
   if(e.key==='Enter'){
     if(active>=0&&!list.hidden){e.preventDefault();pick(items[active]);return}
     const q=input.value.trim(),p=plateOf(q);close();
     if(p&&SM.plate.kind(p)==='nueva'){e.preventDefault();usePlate(p)} // BBBB12 no se confunde con un código; AB1234 sí puede serlo
     else if(q)SM.history.add(q);
   }
 });
}

/* ---------- Comparador (hasta 3 productos de la misma categoría) ---------- */
function toggleCompare(p){
 const SM=window.SM,r=SM.compare.toggle({id:p.id,name:p.name,category:p.category,price:p.price,details:p.details,imagePath:p.imagePath,oem:p.oem||'',stock:p.stock,fitDeclared:p.fitDeclared||'',fitMissing:p.fitMissing||[]});
 if(!r.ok)toast(r.msg);
}
function setupCompare(){
 const SM=window.SM;if(!SM||!$('#productDetail'))return;
 const txt=mk('span'),clear=mk('button',{type:'button',class:'enlace',text:'Limpiar',onclick:()=>SM.compare.clear()}),go=mk('button',{type:'button',class:'button button-primary',text:'Comparar'});
 const tray=mk('div',{class:'sm2-compare-tray',role:'region','aria-label':'Productos para comparar',hidden:true},txt,clear,go);document.body.append(tray);
 const dlg=mk('dialog',{class:'sm2-dialog sm2-compare-dialog','aria-labelledby':'smCmpTitle'});document.body.append(dlg);dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
 const paint=()=>{const l=SM.compare.list();tray.hidden=!l.length;document.body.classList.toggle('con-comparador',!!l.length);txt.textContent=l.length===1?'1 producto elegido. Elige otro para comparar':l.length+' productos elegidos';go.disabled=l.length<2};
 document.addEventListener('sm:compare',paint);paint();
 go.addEventListener('click',()=>{
   const l=SM.compare.list();SM.track('compare_open',{count:l.length});
   const x=mk('button',{type:'button',class:'boton-cerrar',html:icon('x'),'aria-label':'Cerrar comparación',onclick:()=>dlg.close()});
   const rows=[['Producto',p=>mk('div',{},mk('img',{src:photoForProduct(p),alt:'',width:110,height:110}),mk('strong',{text:p.name}))],['Precio',p=>money(p.price)],['Código',p=>p.id],['Código OEM',p=>p.oem||'No registrado'],['Disponibilidad',p=>availabilityText(p)?.text||'Consultar'],['Compatibilidad',p=>compatState(p)?.text||'Por confirmar'],['Garantía',()=>'Según condiciones comerciales'],['Descripción',p=>p.details||'Sin descripción registrada']];
   const prices=l.map(p=>p.price),table=mk('table',{class:'sm2-compare-table'});
   for(const [label,fn] of rows){
     const vals=l.map(fn),differs=vals.every(v=>typeof v==='string')&&new Set(vals).size>1;
     table.append(mk('tr',{},mk('th',{scope:'row',text:label}),...l.map((p,i)=>{const td=mk('td',{class:differs&&label!=='Descripción'?'sm2-diff':null},vals[i]);if(label==='Precio'&&p.price===Math.min(...prices)&&new Set(prices).size>1)td.append(mk('small',{text:'Menor precio'}));return td})));
   }
   table.append(mk('tr',{},mk('th',{scope:'row',text:'Comprar'}),...l.map(p=>mk('td',{},mk('button',{type:'button',class:'button button-primary',text:'Agregar','aria-label':'Agregar al carrito: '+p.name,onclick:()=>{cartProducts.set(p.id,p);addToCart(p.id)}})))));
   dlg.replaceChildren(mk('div',{class:'sm2-dialog-head'},mk('h2',{id:'smCmpTitle',text:'Comparar productos'}),x),mk('p',{class:'sm2-help',text:'Comparamos solo la información registrada en el catálogo. No indicamos que un producto sea mejor que otro: si tienes dudas, consúltanos.'}),mk('div',{class:'sm2-table-scroll',tabindex:'0',role:'region','aria-label':'Tabla comparativa, desplazable'},table));
   dlg.showModal();x.focus();
 });
}

/* ---------- Favoritos ---------- */
const FAV_BATCH=25; // lotes para no exceder el largo de la URL (hasta 60 favoritos)
async function loadFavProducts(ids){
 ids=[...new Set(ids.filter(id=>/^[a-z0-9-]{3,50}$/.test(id)))];if(!ids.length)return [];
 const batches=[];for(let i=0;i<ids.length;i+=FAV_BATCH)batches.push(ids.slice(i,i+FAV_BATCH));
 const parts=await Promise.all(batches.map(b=>catalogRequest('store_products?select=id,name,category,details,price_clp,image_path,active&active=eq.true&id=in.('+b.join(',')+')')));
 return parts.flatMap(data=>Array.isArray(data)?data.filter(validProduct).map(mapProduct):[]);
}
function paintFavCount(){const b=$('#favOpen');if(!b)return;const n=window.SM?.favs.list().length||0,badge=b.querySelector('.cart-badge');if(badge){badge.textContent=String(n);badge.dataset.count=String(n)}b.setAttribute('aria-label',n?'Favoritos, '+n+(n===1?' producto':' productos'):'Ver mis favoritos')}
function setupFavorites(){
 const SM=window.SM,btn=$('#favOpen');if(!SM||!btn)return;paintFavCount();
 const dlg=mk('dialog',{class:'sm2-dialog','aria-labelledby':'smFavTitle'});document.body.append(dlg);dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
 btn.addEventListener('click',async()=>{
   const x=mk('button',{type:'button',class:'boton-cerrar',html:icon('x'),'aria-label':'Cerrar favoritos',onclick:()=>dlg.close()}),body=mk('div',{class:'sm2-fav-list',text:'Consultando precios actuales…'});
   dlg.replaceChildren(mk('div',{class:'sm2-dialog-head'},mk('h2',{id:'smFavTitle',text:'Mis favoritos'}),x),mk('p',{class:'sm2-help',text:'Guardados en este navegador, con el precio vigente del catálogo.'}),body);dlg.showModal();
   const saved=SM.favs.list();if(!saved.length){body.textContent='Aún no guardas productos. Toca el corazón de un producto para guardarlo aquí.';return}
   try{
     const now=remember(await loadFavProducts(saved.map(f=>f.id)));body.replaceChildren();
     for(const f of saved){
       const p=now.find(y=>y.id===f.id),row=mk('div',{class:'sm2-fav-row'},mk('img',{src:photoForProduct(p||{id:'_',category:''}),alt:'',width:64,height:64}),mk('div',{},mk('strong',{text:p?p.name:f.name}),mk('small',{text:p?money(p.price):'Ya no está disponible en el catálogo'})));
       if(p)row.append(mk('button',{type:'button',class:'button button-primary',text:'Agregar','aria-label':'Agregar al carrito: '+p.name,onclick:()=>{cartProducts.set(p.id,p);addToCart(p.id)}}));
       row.append(mk('button',{type:'button',class:'enlace',text:'Quitar','aria-label':'Quitar de favoritos: '+f.name,onclick:()=>{SM.favs.toggle({id:f.id,name:f.name});row.remove()}}));body.append(row);
     }
   }catch{body.textContent='No pudimos consultar los precios actuales. Intenta nuevamente.'}
 });
}

/* ---------- Buscador de la cabecera y menú de categorías (todas las páginas) ---------- */
function setupHeaderSearch(){
 const input=$('#siteSearch');if(!input)return;
 setupSuggestions(input,{live:true,onPick:q=>{location.href='tienda.html?q='+encodeURIComponent(q)},onCategory:c=>{location.href='tienda.html?categoria='+encodeURIComponent(c)}});
 input.form.addEventListener('submit',e=>{if(!input.value.trim()){e.preventDefault();location.href='tienda.html'}});
}
function setupCategoryMenu(){
 const box=$('#catMenuLista');if(!box)return;let done=false;
 const fill=()=>{if(done)return;done=true;loadCategories().then(cats=>{if(!cats.length)return;
   const link=(name,href,label)=>mk('a',{href,html:window.SMIconos?window.SMIconos.svg(name,34):''},mk('span',{text:label||name}));
   box.replaceChildren(link('*','tienda.html','Todo el catálogo'),...cats.map(c=>link(c,'tienda.html?categoria='+encodeURIComponent(c))))}).catch(()=>{done=false})};
 document.addEventListener('sm:menu',fill);$('#catMenuBtn')?.addEventListener('pointerenter',fill,{once:true});
}
function setupCatalogo(){setupSheet();setupShowcase();setupSystemShelf();setupStore();setupHeaderSearch();setupCategoryMenu();setupCompare();setupFavorites();
 document.addEventListener('sm:catalog',()=>{for(const box of document.querySelectorAll('[data-accion]')){const p=productById(box.dataset.accion);if(p)paintAction(box,p)}});
}
