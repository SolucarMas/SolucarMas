/* SOLUCAR MÁS · Catálogo (rediseño 30-12-2026)
   Tarjetas, vitrina de la portada, tienda, ficha de producto, buscador, comparador y favoritos.
   Requiere app.js (carrito, precios y consultas al catálogo) y solucar-v2.js (mi vehículo, WhatsApp, favoritos).
   No inventa datos: precio, stock, foto y compatibilidad salen siempre del catálogo. */
'use strict';
/* Los filtros manuales permiten explorar. Nunca certifican compatibilidad. */
const FIT_YEAR_MIN=1950,FIT_YEAR_MAX=new Date().getFullYear()+1;
function fitYearState(raw){raw=String(raw||'').trim();if(!raw)return {raw:'',value:null,valid:true};const n=Number(raw);const ok=/^\d{4}$/.test(raw)&&n>=FIT_YEAR_MIN&&n<=FIT_YEAR_MAX;return {raw,value:ok?n:null,valid:ok}}
function fitCriteria(){
 const v=id=>String($(id)?.value||'').trim();const y=fitYearState(v('#fitYear'));
 return {brand:v('#fitBrand'),model:v('#fitModel'),year:y.value,engine:v('#fitEngine'),yearRaw:y.raw,yearInvalid:!y.valid};
}
function fitmentActive(){const c=fitCriteria();return !!(c.brand||c.model||c.year||c.engine||c.yearRaw)}
/* Etiqueta con los criterios efectivamente consultados (sin el año inválido). */
function fitmentLabel(c=fitCriteria()){return [c.brand,c.model,c.year?String(c.year):'',c.engine?'motor '+c.engine:''].filter(Boolean).join(' ')}
function fitYearFeedback(){
 const el=$('#fitYear');if(!el)return;const c=fitCriteria();
 el.setCustomValidity(c.yearInvalid?'Ingresa un año entre '+FIT_YEAR_MIN+' y '+FIT_YEAR_MAX+'.':'');el.setAttribute('aria-invalid',c.yearInvalid?'true':'false');
 let m=$('#fitYearError');if(!m&&c.yearInvalid){m=document.createElement('small');m.id='fitYearError';m.className='sm2-field-error';m.setAttribute('role','alert');el.insertAdjacentElement('afterend',m);el.setAttribute('aria-describedby','fitYearError')}
 if(m){m.textContent=c.yearInvalid?'Año fuera de rango: no se usará para verificar compatibilidad.':'';m.hidden=!c.yearInvalid}
}
function compatState(p){
 if(!p||(p.quoteOnly&&!p.mr))return null;
 const v=window.SM?.vehicle.get();
 return window.SMCompat?.assess(p,v)||{kind:'unknown',level:'desconocida',text:'Por confirmar',hint:'No pudimos iniciar la revisión. Consúltanos antes de comprar.'};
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

/* La búsqueda trae aplicaciones públicas del producto, sin incluir el vehículo del cliente. */
// Los dos orígenes se paginan por separado. Las piezas MR solo abren fichas y cotizaciones.
async function searchCatalog(opts={}){
 const main=searchRetail(opts);
 if(!window.SMMR||window.SMMR.retailOnly())return main;
 const [retail,external]=await Promise.allSettled([main,window.SMMR.listing(opts)]);
 if(external.status==='rejected'){
   if(retail.status==='rejected'||opts.offset)throw external.reason;
   return {...retail.value,partial:'No pudimos cargar los repuestos a pedido.'};
 }
 if(retail.status==='rejected'&&(!external.value.total||opts.offset))throw retail.reason;
 const products=retail.value||{items:[],total:0},parts=external.value;
 const items=[];
 for(let i=0;i<Math.max(products.items.length,parts.items.length);i++){
   if(products.items[i])items.push(products.items[i]);
   if(parts.items[i])items.push(parts.items[i]);
 }
 return {items,total:products.total+parts.total,mrTotal:parts.total,partial:retail.status==='rejected'?'No pudimos cargar la compra directa.':''};
}
function listings(r){
 return r.items.flatMap(row=>{
   if(row.mr&&window.SMMR&&row.quote_only===true&&row.price_clp===null&&/^[A-Z0-9][A-Z0-9._/-]{1,47}$/.test(row.mr.sku)){
     return [{id:row.id,name:row.name,category:row.category,quoteOnly:true,price:null,mr:row.mr}];
   }
   return validCatalogItem(row)?[mapProduct(row)]:[];
 });
}
async function searchRetail({q='',category='',offset=0,fit=null}={}){
 const params={p_query:q,p_category:category,p_offset:offset,p_brand:fit?.brand||'',p_model:fit?.model||'',p_year:fit?.year||null,p_engine:fit?.engine||''};
 let r;
 try{r=await catalogRequest('rpc/sm_catalog_fitment_v4',params)}
 catch{
   r=await catalogRequest('rpc/sm_catalog_fitment_v3',params);
   r.items=r.items.map(p=>({...p,applications:null,rulesError:true}));
 }
 if(!Array.isArray(r?.items)||!Number.isSafeInteger(r.total))throw Error('Respuesta inválida');
 return r;
}

/* ---------- Solo lo compatible con mi vehículo ----------
   Con patente, marca y modelo el catálogo muestra únicamente lo que las fichas relacionan con ese vehículo
   (SMCompat.group). «Ver todo el catálogo» lo desactiva hasta cerrar la pestaña o cambiar de vehículo. */
const TODO_KEY='solucar-ver-todo';
const verTodo=()=>{try{return sessionStorage.getItem(TODO_KEY)==='1'}catch{return false}};
const setVerTodo=on=>{try{on?sessionStorage.setItem(TODO_KEY,'1'):sessionStorage.removeItem(TODO_KEY)}catch{ /* modo privado */ }};
const vehicleKnown=()=>{const v=window.SM?.vehicle.get();return !!(v?.brand&&v.model)};
const onlyMine=()=>vehicleKnown()&&!!window.SMCompat?.group&&!verTodo();
const carName=()=>{const v=window.SM.vehicle.get();return [v.brand,v.model,v.year].filter(Boolean).join(' ')};
function changeMode(all){setVerTodo(all);window.SM?.track('filter_vehicle',{all});document.dispatchEvent(new CustomEvent('sm:modo'))}
if(new URLSearchParams(location.search).get('vehiculo')==='1')setVerTodo(false);
document.addEventListener('sm:vehicle',()=>setVerTodo(false)); // se registra antes que las listas

const mineCache=new Map();
/* Trae todas las páginas de una búsqueda: hay que revisar cada ficha antes de contar o mostrar.
   ponytail: tope de 480 productos por consulta; si el catálogo propio crece más, filtrar en el servidor. */
async function allPages(fetchPage,size,max=480){
 const first=await fetchPage(0),items=[...first.items],offsets=[];
 for(let o=size;o<Math.min(first.total,max);o+=size)offsets.push(o);
 for(let i=0;i<offsets.length;i+=6)for(const page of await Promise.all(offsets.slice(i,i+6).map(fetchPage)))items.push(...page.items);
 return items;
}
async function mineParts(v){
 const MR=window.SMMR;if(!MR||MR.retailOnly())return [];
 const found=new Map(),add=list=>{for(const p of listings({items:list}))found.set(p.id,p)};
 for(const model of window.SMCompat.modelNames(v)){
   add(await allPages(off=>MR.parts({make:v.brand,model,yr:v.year||0,off}),MR.PAGE));
   if([...found.values()].some(p=>window.SMCompat.group(p,v)))break;
 }
 // Aceites y ampolletas no traen vehículos en su ficha: se comparan con el manual del fabricante, si lo hay.
 if(window.SMManual?.key(v))for(const list of await Promise.all([{f:'lubricantes',q:'aceite'},{f:'iluminacion',q:'ampolleta'}].map(x=>allPages(off=>MR.parts({...x,off}),MR.PAGE))))add(list);
 return [...found.values()];
}
function mineProducts(){
 const v=window.SM.vehicle.get(),key=JSON.stringify([v.brand,v.model,v.year,!!window.SMMR?.retailOnly()]);
 if(mineCache.has(key))return mineCache.get(key);
 const task=Promise.allSettled([allPages(offset=>searchRetail({offset}),PAGE_SIZE).then(items=>listings({items})),mineParts(v)]).then(([own,parts])=>{
   if(own.status==='rejected'&&parts.status==='rejected')throw own.reason;
   const failed=own.status==='rejected'?'No pudimos cargar la compra directa.':parts.status==='rejected'?'No pudimos cargar los repuestos a pedido.':'';
   if(failed)mineCache.delete(key);
   return {items:[...(parts.value||[]),...(own.value||[])],partial:failed};
 });
 mineCache.set(key,task);task.catch(()=>mineCache.delete(key));return task;
}
/* Misma búsqueda del catálogo, pero dentro de lo que le sirve al vehículo. */
async function searchMine({q='',category='',partsOnly=false}={}){
 const {items,partial}=await mineProducts(),v=window.SM.vehicle.get(),SM=window.SM;
 const plain=t=>SM.deaccent(String(t||'')).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const order={si:0,confirmar:1,cuidado:2},mine=[];
 for(const p of items){const group=partsOnly&&!p.mr?null:window.SMCompat.group(p,v);if(group)mine.push({p,group,text:plain([p.name,p.category,p.oem,p.id,p.mr?.brand,p.mr?.spec,p.mr?.sku].join(' '))})}
 const withWords=text=>{const words=plain(text).split(' ').filter(w=>w&&!['de','del','para','la','el','y'].includes(w)).map(w=>w.length>4?w.replace(/s$/,''):w);return mine.filter(x=>words.every(w=>x.text.includes(w)))};
 let hits=mine,used=q;
 if(q)for(const term of [q,...SM.searchCandidates(q).slice(1)]){hits=withWords(term);used=term;if(hits.length)break}
 if(!hits.length)used=q;
 const categories=new Set(hits.map(x=>x.p.category));
 if(category)hits=hits.filter(x=>x.p.category===category);
 // Primero lo que la ficha relaciona con el vehículo; después lo que solo respalda el manual.
 const named=x=>x.group==='confirmar'&&window.SMCompat.assess(x.p,v)?.manual?1:0;
 hits=hits.map((x,i)=>[x,i]).sort((a,b)=>order[a[0].group]-order[b[0].group]||named(a[0])-named(b[0])||a[1]-b[1]).map(a=>a[0]);
 const groups={si:[],confirmar:[],cuidado:[]};for(const x of hits)groups[x.group].push(x.p);
 const engines=[...new Set(groups.confirmar.flatMap(p=>window.SMCompat.assess(p,v)?.engines||[]))].sort();
 return {mine:true,groups,items:hits.map(x=>x.p),total:hits.length,parts:groups.si.length+groups.confirmar.length,mrTotal:hits.filter(x=>x.p.mr).length,engines,categories,used,partial};
}
function useEngine(code){
 const SM=window.SM,v=SM.vehicle.get();
 SM.vehicle.set({...v,engine:[v.enginePending?'':v.engine,code].filter(Boolean).join(' '),enginePending:false});
 toast('Motor '+code+' agregado a tu vehículo');
}
const mineCount=r=>r.parts.toLocaleString('es-CL')+(r.parts===1?' repuesto para tu vehículo':' repuestos para tu vehículo')+(r.groups.cuidado.length?' y '+r.groups.cuidado.length+' de limpieza':'');
/* Aviso con el vehículo activo y el cambio entre «solo lo compatible» y «todo». */
function modeBar(){
 const v=window.SM?.vehicle.get();if(!v)return null;
 const SM=window.SM,mine=onlyMine(),btn=(text,onclick)=>mk('button',{type:'button',class:'enlace',text,onclick});
 if(!vehicleKnown())return mk('div',{class:'fit-resumen'},mk('span',{html:ico('car',24)}),mk('div',{},mk('strong',{text:'Falta la marca y el modelo de tu vehículo'}),mk('p',{text:'Complétalos para ver solo los productos que le sirven. Por ahora ves todo el catálogo.'})),btn('Completar datos',()=>SM.openVehicle({manual:true})));
 return mk('div',{class:'fit-resumen'},mk('span',{html:ico('car',24)}),
   mk('div',{},mk('strong',{text:(mine?'Solo lo compatible con ':'Todo el catálogo. Tu vehículo es ')+SM.vehicle.label(v)}),mk('p',{text:mine?'Ocultamos lo que no le sirve y lo que no tiene ficha para tu modelo.':'Hay productos que no le sirven a tu vehículo.'})),
   mk('div',{class:'fit-acciones'},btn('Editar datos',()=>SM.openVehicle({manual:true})),btn(mine?'Ver todo el catálogo':'Ver solo lo compatible',()=>changeMode(mine))));
}
function engineChoice(engines){
 if(!engines.length)return null;
 return mk('div',{class:'grupo-motor'},mk('strong',{text:engines.length===1?'¿Tu motor es '+engines[0]+'?':'¿Cuál es el código de tu motor?'}),
   mk('div',{class:'fit-opciones',role:'group','aria-label':'Código de motor'},...engines.map(c=>mk('button',{type:'button',text:engines.length===1?'Sí, es '+c:c,onclick:()=>useEngine(c)})),mk('button',{type:'button',text:'Es otro',onclick:()=>window.SM.openVehicle({manual:true})})),
   mk('small',{text:'El código está en la etiqueta del motor o en los documentos del vehículo. Si no lo sabes, lo confirmamos contigo al cotizar.'}));
}
/* Tarjetas agrupadas: compatibles, por confirmar y limpieza. */
function mineNodes(r,{level='h3',limit=Infinity,card=p=>productCell(p,level),sort=x=>x,q='',category=''}={}){
 const nodes=[],title=level==='h2'?'h2':'h3',car=carName();let left=limit;
 if(!r.parts&&category!=='Limpieza'){
   const what=q?'«'+q+'»':category?category.toLowerCase():'repuestos',u=new URL('index.html',location.href);if(q||category)u.searchParams.set('repuesto',(q||category).slice(0,120));u.hash='cotizar';
   nodes.push(mk('div',{class:'grilla-aviso'},mk(title,{class:'grupo-titulo',text:'Aún no tenemos '+what+' con ficha para tu '+car}),mk('p',{text:'Lo buscamos por ti: cotiza con tu patente y confirmamos la pieza, el precio y la disponibilidad.'}),
     mk('div',{class:'sm2-actions'},mk('a',{class:'button button-primary',href:u.href,text:'Cotizar con mi patente'}),mk('button',{type:'button',class:'button button-outline',text:'Ver todo el catálogo',onclick:()=>changeMode(true)}))));
 }
 for(const [key,text,hint] of [['si','Compatibles con tu '+car,'La ficha técnica incluye tu vehículo.'],['confirmar','Para tu modelo, falta confirmar un dato','Revisa el motor, la versión o la especificación antes de pedirlos.'],['cuidado','Limpieza y cuidado','No dependen del modelo. Revisa en qué superficie se usa cada uno.']]){
   const list=sort(r.groups[key]).slice(0,Math.max(0,left));if(!list.length)continue;left-=list.length;
   nodes.push(mk('div',{class:'grilla-grupo'},mk(title,{class:'grupo-titulo',text}),mk('p',{text:hint}),key==='confirmar'?engineChoice(r.engines):null),...list.map(card));
 }
 return stagger(nodes);
}
/* En modo «mi vehículo» el menú solo ofrece categorías con resultados. */
function paintRail(rail,r,current){for(const b of rail.querySelectorAll('button[data-category]'))b.hidden=!!r&&!!b.dataset.category&&b.dataset.category!==current&&!r.categories.has(b.dataset.category)}
const mineKey=r=>JSON.stringify([r.groups.si,r.groups.confirmar,r.groups.cuidado].map(l=>l.map(p=>p.id)));

/* ---------- Tarjeta de producto ----------
   Toda la tarjeta abre la ficha. Encima quedan solo las acciones que se usan al comprar:
   agregar (que se convierte en «− 1 +»), guardar y comparar. */
const tieneVistas=p=>!p.imagePath&&!p.quoteOnly&&/^(jet|motorlife)-/.test(p.id)&&!!window.SMIconos?.fotoLocal?.(p.id);
function vistasEnvase(p,box,photo){
 box.querySelector('.vistas-envase')?.remove();
 box.classList.toggle('con-vistas',tieneVistas(p));
 if(!tieneVistas(p))return;
 const grupo=mk('div',{class:'vistas-envase',role:'group','aria-label':'Vistas del producto'});
 const vistas=[['Frente','frente-'],['Ángulo','angulo-']];
 function seleccionar(i){
   photo.classList.remove('ampliada');
   photo.onerror=i===1?()=>seleccionar(0):null;
   photo.src=vistas[i][1]+p.id+'.webp';
   photo.alt=p.name+' · '+vistas[i][0];
   Array.from(grupo.children).forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
 }
 vistas.forEach(([text],i)=>grupo.append(mk('button',{type:'button',text,onclick:()=>seleccionar(i)})));
 box.append(grupo);seleccionar(0);
}
function productCell(p,level='h3'){
 if(p.mr)return window.SMMR.card(p.mr,window.SM?.vehicle.get(),level);
 const cell=mk('article',{class:'celda product-card','data-id':p.id});
 const photo=mk('div',{class:'celda-foto'});
 if(hasPhoto(p)){
   const img=mk('img',{src:tieneVistas(p)?'frente-'+p.id+'.webp':photoForProduct(p),alt:'',width:440,height:440,loading:'lazy',decoding:'async'});
   img.addEventListener('error',()=>{img.replaceWith(drawing(p))},{once:true});
   photo.append(img);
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
const drawing=p=>mk('span',{class:'celda-dibujo',html:window.SMIconos?window.SMIconos.svg(p.category,96):''});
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
 const photo=$('#productDetailPhoto'),box=photo.parentElement;
 photo.onerror=null;photo.classList.remove('ampliada');box.classList.toggle('sin-foto',!hasPhoto(p));photo.src=photoForProduct(p);photo.alt=hasPhoto(p)?'Imagen de '+p.name:'';
 photo.onclick=hasPhoto(p)?()=>photo.classList.toggle('ampliada'):null;photo.title=hasPhoto(p)?'Toca para ampliar':'';
 vistasEnvase(p,box,photo);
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
// Se solicita una vez por modelo y año. No enviar la patente al lector de manuales.
let manualRevision=0;
function refreshManual(retry=false){
 const model=window.SMManual,v=window.SM?.vehicle.get(),rev=++manualRevision;
 if(!model?.key(v))return;
 const key=model.key(v);
 const repaint=()=>{
   if(rev!==manualRevision||key!==model.key(window.SM.vehicle.get()))return;
   for(const el of document.querySelectorAll('.product-card[data-id]')){
     const item=productById(el.dataset.id),tag=el.querySelector('.celda-estado [data-compat]');
     if(!item||!tag)continue;
     const state=compatState(item);if(state)tag.replaceWith(badge(state));
   }
   if(window.SMMR)document.dispatchEvent(new CustomEvent('sm:manual',{detail:{}}));
   if(sheetProduct)paintSheetState();
   if($('#cartPanel')?.classList.contains('open'))renderCart();
 };
 const work=model.load(v,retry);
 if(retry)repaint();
 work.then(repaint).catch(()=>{});
}
function manualEvidence(res,st){
 const source=st.manual?.source||st.referenceOnly;
 if(!source)return;
 if(st.manual?.rows?.length){
   const dl=mk('dl',{class:'manual-datos'});
   for(const [name,value] of st.manual.rows)dl.append(mk('div',{},mk('dt',{text:name}),mk('dd',{text:value})));
   res.append(dl);
 }
 const link=mk('a',{class:'manual-link',target:'_blank',href:source.url,rel:'noopener noreferrer',
  text:source.title+(source.page?' · pág. '+source.page:' · Abrir manual')+' ↗'});
 res.append(mk('div',{class:'manual-fuente'},link,mk('small',{text:source.edition})));
}

function paintSheetState(){
 const p=sheetProduct,box=$('#productDetailStatus'),veh=$('#productDetailVehicle');if(!p||!box||!veh)return;
 const av=availabilityText(p),SM=window.SM;box.replaceChildren();veh.replaceChildren();veh.hidden=!!p.quoteOnly;
 if(av)box.append(badge(av));if(p.quoteOnly||!SM)return;
 const st=compatState(p),v=SM.vehicle.get(),known=!!(v?.brand||v?.model);
 const btn=(text,onclick)=>mk('button',{type:'button',class:'enlace',text,onclick});
 const manual=()=>SM.openVehicle({manual:true});
 const heading=mk('div',{class:'fit-cabecera'},mk('span',{html:ico('car',21)}),mk('strong',{text:st.surface?'¿Dónde se puede usar?':'¿Le sirve a tu vehículo?'}));
 if(window.SMCompat)heading.append(mk('span',{class:'fit-ia',text:'Asistente IA'}));
 veh.append(heading);
 if(known){
   veh.append(mk('div',{class:'ficha-vehiculo-fila'},SM.plateTag(v),mk('strong',{text:[SM.vehicle.label(v),v.fuel].filter(Boolean).join(' · ')}),btn('Cambiar',()=>SM.openVehicle())));
 }else if(!st.surface){
   veh.append(SM.plateForm({id:'fichaPatente',button:'Revisar',quiet:true,source:'ficha',value:v?.plate||'',label:'Ingresa tu patente'}));
   if(v?.plate)veh.append(mk('p',{text:'No pudimos identificar el vehículo con esa patente. Puedes ingresar los datos a mano.'}));
   veh.append(btn('Ingresar datos manualmente',manual));
 }
 const res=mk('div',{class:'fit-resultado','aria-live':'polite','data-estado':st.level});
 if(st.kind!=='neutral')res.append(badge(st));
 res.append(mk('p',{text:st.hint}));
 manualEvidence(res,st);
 if(st.manualError)res.append(btn('Reintentar lectura del manual',()=>refreshManual(true)));
 if(st.rule){
   const r=st.rule;
   const evidence=[r.brand+' '+r.model,r.year_from===r.year_to?r.year_from:r.year_from+'–'+r.year_to,r.engine==='*'?'Todos los motores':'Motor '+r.engine,r.version==='*'?'Todas las versiones':'Versión '+r.version,r.reference?'Ref. '+r.reference:''].filter(Boolean).join(' · ');
   res.append(mk('small',{text:evidence}),mk('small',{text:'Fuente · '+r.source}));
 }
 if(v?.enginePending&&st.missing?.includes('motor'))res.append(mk('small',{text:'El dato recibido parece un número de serie. Si conoces el código de motor o la cilindrada, agrégalo a tu vehículo.'}));
 if(known&&st.missing?.length)res.append(btn('Completar '+st.missing.join(', '),manual));
 else if(known&&st.level==='revision')res.append(btn('Revisar datos del vehículo',manual));
 if(p.rulesError)res.append(btn('Reintentar consulta',()=>{p.rulesError=false;p.applications=null;checkSheet(p)}));
 veh.append(res);
 const question=st.manualBusy?null:st.manual?st.manual.question:window.SMCompat?.question(p);
 const noEdition=known&&v.year&&!st.manual&&!st.manualBusy&&!st.referenceOnly&&!st.manualError&&!st.rule&&
   window.SMManual?.section(p,window.SMCompat?.family(p.name))&&!window.SMManual?.key(v);
 if(noEdition)res.append(mk('small',{text:'Todavía no tenemos una edición oficial identificada para este modelo y año.'}));
 if(question&&['desconocida','parcial'].includes(st.level)){
   const answer=mk('p',{role:'status',class:'fit-respuesta',hidden:true});
   const group=mk('div',{class:'fit-opciones',role:'group','aria-label':question.label});
   for(const value of question.choices){
     const b=mk('button',{type:'button',text:value,'aria-pressed':'false',onclick:()=>{
       const reset=b.getAttribute('aria-pressed')==='true';
       for(const item of group.children)item.setAttribute('aria-pressed',String(item===b&&!reset));
       const [level,text]=question.compare(value);
       answer.hidden=reset;answer.textContent=reset?'':text;answer.dataset.estado=level;
     }});
     group.append(b);
   }
   const block=mk('div',{class:'fit-pregunta'},mk('strong',{text:question.label}),group,answer);
   if(known&&!st.manual&&(noEdition||st.referenceOnly||st.manualError))veh.append(mk('details',{class:'fit-metodo'},mk('summary',{text:'Comparar a mano'}),block));
   else veh.append(block);
 }
 if(window.SMCompat)veh.append(mk('details',{class:'fit-metodo'},mk('summary',{text:'Cómo se revisa'}),mk('p',{text:'La IA identifica el producto en tu navegador. Comparamos tu vehículo con las fichas técnicas y, para los modelos disponibles, consultamos el manual del fabricante por modelo y año. El lector de manuales no recibe tu patente. Una coincidencia parcial no confirma la compra.'})));
 if(p.applications==null&&!p.rulesError)checkSheet(p);
}
async function checkSheet(p){
 if(p.checking)return;
 p.checking=true;
 try{
   const rows=await catalogRequest('sm_vehicle_applications?select=brand,model,year_from,year_to,engine,version,verdict,source,reference,product_name&enabled=eq.true&product_id=eq.'+encodeURIComponent(p.id));
   if(!Array.isArray(rows)||rows.length>=1000)throw Error('Ficha incompleta');
   p.applications=rows.filter(x=>x.product_name===p.name);p.rulesError=false;
 }catch{p.rulesError=true}
 finally{p.checking=false;if(sheetProduct===p)paintSheetState()}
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
 document.addEventListener('sm:vehicle',()=>{if(sheetProduct)paintSheetState()});
}

/* ---------- Vitrina de la portada: la categoría cambia los productos sin salir de la página ---------- */
const SHOWCASE_SIZE=12;
function setupShowcase(){
 const grid=$('#homeFeatured'),rail=$('#homeCategories');if(!grid||!rail)return;
 const count=$('#homeCount'),more=$('#homeMore'),cache=new Map();let current='',serial=0,mine=null,bar=null;
 new MutationObserver(()=>paintRail(rail,mine,current)).observe(rail,{childList:true});
 const mark=()=>rail.querySelectorAll('button[data-category]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.category===current)));
 const rank=p=>p.quoteOnly?2:hasPhoto(p)?0:1; // primero lo que tiene precio y foto; se respeta el orden del catálogo
 skeletons(grid,SHOWCASE_SIZE);
 function paintMine(r,category){
   productList=remember(r.items);for(const p of r.items)if(!p.quoteOnly&&cart[p.id])cartProducts.set(p.id,p);
   grid.replaceChildren(...mineNodes(r,{limit:SHOWCASE_SIZE,category}));grid.setAttribute('aria-busy','false');
   count.textContent=mineCount(r);
   more.href='tienda.html?vehiculo=1'+(category?'&categoria='+encodeURIComponent(category):'');more.textContent=r.total>SHOWCASE_SIZE?'Ver los '+r.total+' para mi vehículo':'Abrir en la tienda';
 }
 function paint(r,category){
   const items=remember(listings(r));
   const shown=(r.mrTotal?items:items.map((p,i)=>[rank(p),i,p]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(x=>x[2])).slice(0,SHOWCASE_SIZE);
   productList=items;for(const p of items)if(!p.quoteOnly&&cart[p.id])cartProducts.set(p.id,p);
   grid.replaceChildren(...stagger(shown.map(p=>productCell(p))));grid.setAttribute('aria-busy','false');
   const total=r.total.toLocaleString('es-CL'),plural=r.total===1?' producto':' productos';
   count.textContent=total+plural+(category?' en '+category:'');
   more.href='tienda.html'+(category?'?categoria='+encodeURIComponent(category):'');
   more.textContent=r.total>shown.length?'Ver los '+total+plural+(category?' de '+category:''):'Abrir el catálogo completo';
   if(!shown.length)grid.replaceChildren(mk('p',{class:'grilla-aviso',text:'Todavía no hay productos publicados en esta categoría. Escríbenos y lo buscamos por ti.'}));
 }
 async function show(category){
   const my=++serial;current=category;mark();grid.setAttribute('aria-busy','true');
   try{
     bar?.remove();bar=modeBar();if(bar)grid.before(bar);
     if(onlyMine()){
       grid.classList.add('cambiando');const r=await searchMine({category});if(my!==serial)return;
       grid.classList.remove('cambiando');mine=r;paintRail(rail,mine,category);paintMine(r,category);return;
     }
     mine=null;paintRail(rail);
     let r=cache.get(category);
     if(!r){grid.classList.add('cambiando');r=await searchCatalog({category});cache.set(category,r)}
     if(my!==serial)return;grid.classList.remove('cambiando');paint(r,category);
   }catch(e){if(my!==serial)return;console.warn('Vitrina:',e);grid.classList.remove('cambiando');failed(()=>show(category))}
 }
 function failed(retry){
   grid.setAttribute('aria-busy','false');count.textContent='No pudimos cargar los productos';
   grid.replaceChildren(mk('div',{class:'grilla-aviso'},mk('p',{text:'El catálogo no responde en este momento. Puedes reintentar o pedirnos el repuesto directamente.'}),mk('div',{class:'sm2-actions'},mk('button',{type:'button',class:'button button-primary',text:'Reintentar',onclick:retry}),mk('a',{class:'button button-outline',href:'#cotizar',text:'Cotizar por patente'}))));
 }
 rail.addEventListener('click',e=>{const b=e.target.closest('button[data-category]');if(!b||b.dataset.category===current)return;window.SM?.track('filter_category',{category:b.dataset.category,source:'home'});b.scrollIntoView({block:'nearest',inline:'center',behavior:reducedMotion()?'auto':'smooth'});show(b.dataset.category)});
 document.addEventListener('sm:vehicle',()=>{if(catalogReady)show(current='')});
 document.addEventListener('sm:modo',()=>{if(catalogReady)show('')});
 document.addEventListener('sm:manual',async()=>{if(!mine||!onlyMine())return;const my=serial,was=mineKey(mine),r=await searchMine({category:current}).catch(()=>null);if(r&&my===serial&&mineKey(r)!==was){mine=r;paintRail(rail,mine,current);paintMine(r,current)}});
 document.addEventListener('sm:catalog',e=>{if(!e.detail.ready)failed(()=>loadEditableCatalog())});
 repaintStore=()=>show(current);
}

/* ---------- Páginas por sistema (repuestos-*.html): productos reales de sus categorías ----------
   Las categorías se reconocen por su dibujo (iconos-repuestos.js), así sirven aunque cambien de nombre en el catálogo.
   Si ninguna calza, se busca por el nombre de la pieza. */
function setupSystemShelf(){
 const grid=$('#sistemaProductos');if(!grid)return;
 const count=$('#sistemaCuenta'),more=$('#sistemaMas'),wanted=grid.dataset.iconos.split(' '),query=grid.dataset.buscar;let serial=0,bar=null;
 skeletons(grid,8);
 async function load(){
   const my=++serial;grid.setAttribute('aria-busy','true');
   try{
     let names=await loadCategories().catch(()=>[]);names=window.SMMR?.categories(names)||names;
     const mine=names.filter(n=>wanted.includes(({Encendido:'bateria',Combustible:'motor'})[n]||window.SMIconos?.clave(n))).slice(0,4);
     bar?.remove();bar=modeBar();if(bar)grid.before(bar);
     if(onlyMine()){
       const r=await searchMine();if(my!==serial)return;
       const fits=p=>mine.includes(p.category),groups={si:r.groups.si.filter(fits),confirmar:r.groups.confirmar.filter(fits),cuidado:[]};
       const items=[...groups.si,...groups.confirmar],own={...r,groups,items,total:items.length,parts:items.length,engines:items.length?r.engines:[]};
       productList=remember(items);for(const p of items)if(!p.quoteOnly&&cart[p.id])cartProducts.set(p.id,p);
       grid.replaceChildren(...mineNodes(own,{limit:SHOWCASE_SIZE,q:items.length?'':query}));grid.setAttribute('aria-busy','false');
       count.textContent=mineCount(own);more.href='tienda.html?vehiculo=1';more.textContent='Ver todo lo compatible';return;
     }
     let sets=(await Promise.all(mine.map(category=>searchCatalog({category}).then(r=>({r,category}))))).filter(x=>x.r.total);
     let href=sets.length===1?'tienda.html?categoria='+encodeURIComponent(sets[0].category):'tienda.html?q='+encodeURIComponent(query);
     if(!sets.length)sets=[{r:await searchCatalog({q:query}),category:''}];
     if(my!==serial)return;
     const lists=sets.map(({r})=>listings(r));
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
 for(const type of ['sm:vehicle','sm:modo'])document.addEventListener(type,()=>{if(catalogReady)load()});
 document.addEventListener('sm:catalog',e=>{if(!e.detail.ready)failed()});
 repaintStore=load;
}

/* ---------- Tienda ---------- */
const FIT_FIELDS=['#fitBrand','#fitModel','#fitYear','#fitEngine'];
function setupStore(){
 if(window.SMMR?.start())return;
 const grid=$('#productsGrid');if(!grid)return;
 const SM=window.SM,params=new URLSearchParams(location.search);
 let mine=null,mrTotal,category=params.get('categoria')||'',requested=params.get('producto'),linkOpened=false,page=0,serial=0,debounce,usedQuery='';
 const search=$('#storeSearch'),next=$('#catalogNext'),moreBox=$('#catalogMoreBox'),sortSel=$('#sortSelect'),notice=$('#searchNotice'),count=$('#catalogCount'),empty=$('#noResults'),title=$('#catalogHeading'),rail=$('#productFilters');
 const fitOnly=$('#fitOnly'),fitRow=$('#fitOnlyRow');
 if(params.get('q'))search.value=params.get('q').slice(0,100);
 const clearFit=()=>{for(const id of FIT_FIELDS)$(id).value='';fitYearFeedback()};
 const showBar=()=>{const bar=modeBar(),box=$('#fitOverview');fitRow.hidden=fitOnly.disabled=!vehicleKnown();fitOnly.checked=onlyMine();if(!box)return;box.hidden=!bar;box.classList.toggle('fit-modo',vehicleKnown());if(bar)box.replaceChildren(...bar.childNodes);else box.replaceChildren()};
 const markCategory=()=>rail.querySelectorAll('button[data-category]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.category===category)));
 function sorted(list){
   const mode=sortSel.value;
   if(mode==='precio-asc')return [...list].sort((a,b)=>(a.quoteOnly?Infinity:a.price)-(b.quoteOnly?Infinity:b.price));
   if(mode==='precio-desc')return [...list].sort((a,b)=>(b.quoteOnly?-1:b.price)-(a.quoteOnly?-1:a.price));
   return list;
 }
 function draw(from=0){
   const list=sorted(productList);
   if(mine)grid.replaceChildren(...mineNodes(mine,{level:'h2',sort:sorted,q:search.value.trim(),category}));
   else if(from&&sortSel.value==='relevancia')grid.append(...stagger(list.slice(from).map(p=>productCell(p,'h2'))));
   else grid.replaceChildren(...stagger(list.map(p=>productCell(p,'h2'))));
   grid.setAttribute('aria-busy','false');
   const q=search.value.trim();window.SMMR?.bridge(q,mrTotal);title.textContent=category||(q?'Resultados de búsqueda':mine?'Para tu vehículo':'Catálogo');
   count.textContent=(catalogTotal===1?'1 producto':catalogTotal.toLocaleString('es-CL')+' productos')+(usedQuery?' para «'+usedQuery+'»':'');
   if(mine)count.textContent=mineCount(mine)+(usedQuery?' para «'+usedQuery+'»':'');
   const seen=productList.length;moreBox.hidden=seen>=catalogTotal;
   $('#catalogPage').textContent='Viste '+seen.toLocaleString('es-CL')+' de '+catalogTotal.toLocaleString('es-CL')+' productos';
   $('#catalogBar').style.transform='scaleX('+(catalogTotal?seen/catalogTotal:1)+')';
   $('#sortNote').hidden=sortSel.value==='relevancia'||seen>=catalogTotal;
   empty.hidden=!!mine||productList.length>0;if(!empty.hidden)emptyState();
   if(!linkOpened&&requested){linkOpened=true;openLinked(requested)}
 }
 // Un enlace compartido abre su ficha aunque el producto no esté en la lista visible.
 async function openLinked(id){
   if(!productById(id))try{remember(await loadFavProducts([id]))}catch{ /* se avisa abajo */ }
   if(productById(id))openProduct(id);else toast('El producto compartido ya no está disponible');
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
   if(fitmentActive())chips.push(['Filtro: '+(fitmentLabel()||'sin datos válidos')+(fitCriteria().yearInvalid?' (año no verificado)':''),clearFit]);
   box.replaceChildren(...chips.map(([text,fn])=>mk('button',{type:'button',html:'<span></span>'+ico('bad',16),'aria-label':'Quitar filtro '+text,onclick:()=>{fn();load()}})));
   [...box.children].forEach((b,i)=>{b.firstElementChild.textContent=chips[i][0]});
   if(chips.length>1)box.append(mk('button',{type:'button',class:'enlace',text:'Limpiar todo',onclick:clearAll}));box.hidden=!chips.length;
 }
 function clearAll(){search.value='';category='';clearFit();markCategory();load()}
 const say=(text,...extra)=>{notice.replaceChildren(text,...extra);notice.hidden=false};
 function keepUrl(raw){
   const u=new URL(location.href);raw?u.searchParams.set('q',raw):u.searchParams.delete('q');category?u.searchParams.set('categoria',category):u.searchParams.delete('categoria');if(!onlyMine())u.searchParams.delete('vehiculo');history.replaceState(null,'',u.pathname+u.search+u.hash);
 }
 async function load(append=false){
   if(!catalogReady)return;const my=++serial;clearTimeout(debounce);
   if(append){page++;next.disabled=true;next.textContent='Cargando…'}else{page=0;showBar();notice.hidden=true;empty.hidden=true;moreBox.hidden=true;grid.setAttribute('aria-busy','true');skeletons(grid,8);count.textContent='Buscando…';paintChips();fitYearFeedback()}
   const raw=search.value.trim();
   if(SM&&SM.plate.kind(SM.plate.normalize(raw))==='nueva'&&/^[a-z0-9 .·-]{6,9}$/i.test(raw)){
     grid.setAttribute('aria-busy','false');say('Elige la patente en las sugerencias o presiona Enter para identificar tu vehículo.');draw();return;
   }
   let fit=fitmentActive()?fitCriteria():null,q=append?usedQuery:raw;
   const live=()=>my===serial;
   try{
     if(onlyMine()&&!append){
       const r=await searchMine({q:raw,category});if(!live())return;
       mine=r;paintRail(rail,mine,category);mrTotal=r.mrTotal;catalogTotal=r.total;usedQuery=r.used;productList=remember(r.items);
       for(const p of productList)if(!p.quoteOnly&&cart[p.id])cartProducts.set(p.id,p);
       if(r.partial)say(r.partial,mk('button',{type:'button',class:'enlace',text:'Reintentar',onclick:()=>load()}));
       else if(raw&&r.total&&r.used!==raw)say(`No encontramos «${raw}» para tu vehículo. Mostramos resultados para «${r.used}».`);
       draw();keepUrl(raw);if(raw){SM.track(r.total?'search':'search_no_results',{query_length:raw.length,results:r.total});if(r.total)SM.history.add(raw)}
       return;
     }
     mine=null;paintRail(rail);
     let r=await searchCatalog({q,category,offset:page*PAGE_SIZE,fit});if(!live())return;
     if(!append&&!r.total){
       // Nunca un callejón sin salida: 1) sinónimos y errores de tipeo, 2) sin filtro de vehículo, 3) en todas las categorías.
       const similar=raw&&SM?SM.searchCandidates(raw).slice(1):[];
       const firstHit=async(terms,where)=>{for(const alt of terms){const x=await searchCatalog({...where,q:alt});if(!live())return null;if(x.total)return {x,alt}}return null};
       if(similar.length){const hit=await firstHit(similar,{category,fit});if(!live())return;if(hit){r=hit.x;q=hit.alt;say(`No encontramos «${raw}». Mostramos resultados para «${q}».`)}}
       if(!r.total&&fit){const label=fitmentLabel(fit),hit=await firstHit([raw,...similar],{category});if(!live())return;if(hit){r=hit.x;q=hit.alt;fit=null;clearFit();paintChips();
         say('Aún no tenemos compatibilidad registrada para '+(label||'ese vehículo')+(raw||category?' en esta búsqueda':'')+'. Te mostramos los productos disponibles: consúltanos antes de comprar. ',mk('a',{href:'index.html#cotizar',text:'Cotizar con mi patente'}))}}
       if(!r.total&&category&&raw){const was=category,hit=await firstHit([raw,...similar],{category:''});if(!live())return;if(hit){r=hit.x;q=hit.alt;category='';markCategory();paintChips();say(`No hay resultados para «${raw}» en ${was}. Mostramos los de todo el catálogo.`)}}
     }
     const from=append?productList.length:0,seen=new Set(append?productList.map(p=>p.id):[]);
     const items=remember(listings(r).filter(p=>!seen.has(p.id)));
     if(r.partial)say(r.partial,mk('button',{type:'button',class:'enlace',text:'Reintentar',onclick:()=>load()}));
     mrTotal=r.mrTotal;catalogTotal=r.total;usedQuery=q;productList=append?[...productList,...items]:items;
     for(const p of productList)if(!p.quoteOnly&&cart[p.id])cartProducts.set(p.id,p);
     draw(from);if(append)grid.children[from]?.querySelector('.celda-nombre')?.focus({preventScroll:true});
     if(raw&&!append){SM?.track(catalogTotal?'search':'search_no_results',{query_length:raw.length,results:catalogTotal});if(catalogTotal)SM?.history.add(raw)}
     keepUrl(raw);
   }catch(e){if(!live())return;console.warn(e);
     if(append){page--;toast('No pudimos cargar más productos. Intenta de nuevo.')}
     else failed(()=>load());
   }finally{if(live()){next.disabled=false;next.textContent='Ver más productos'}}
 }
 function failed(retry){
   count.textContent='No pudimos cargar el catálogo';grid.setAttribute('aria-busy','false');moreBox.hidden=true;
   grid.replaceChildren(mk('div',{class:'grilla-aviso'},mk('p',{text:'No pudimos cargar los productos. Revisa tu conexión e intenta nuevamente.'}),mk('div',{class:'sm2-actions'},mk('button',{type:'button',class:'button button-primary',text:'Reintentar',onclick:retry}),mk('a',{class:'button button-outline',href:'index.html#cotizar',text:'Cotizar por patente'}))));
 }
 rail.addEventListener('click',e=>{const b=e.target.closest('button[data-category]');if(!b)return;category=b.dataset.category;markCategory();SM?.track('filter_category',{category});b.scrollIntoView({block:'nearest',inline:'center',behavior:reducedMotion()?'auto':'smooth'});load()});
 new MutationObserver(()=>{markCategory();paintRail(rail,mine,category)}).observe(rail,{childList:true});
 next.addEventListener('click',()=>load(true));
 search.addEventListener('input',()=>{clearTimeout(debounce);++serial;debounce=setTimeout(()=>load(),320)});
 search.form?.addEventListener('submit',e=>{e.preventDefault();load();if(matchMedia('(max-width:999px)').matches)search.blur()});
 sortSel.addEventListener('change',()=>{SM?.track('sort',{mode:sortSel.value});draw()});
 $('#fitYear').setAttribute('max',String(FIT_YEAR_MAX));$('#fitYear').addEventListener('input',fitYearFeedback);
 for(const id of FIT_FIELDS)$(id).addEventListener('change',()=>{fitYearFeedback();SM?.track('filter_vehicle',{});if(fitmentActive())setVerTodo(true);load()});
 $('#fitClear').addEventListener('click',()=>{clearFit();load()});
 fitOnly.addEventListener('change',()=>changeMode(!fitOnly.checked));
 document.addEventListener('sm:modo',()=>{if(onlyMine())clearFit();if(catalogReady)load()});
 document.addEventListener('sm:vehicle',()=>{clearFit();if(catalogReady)load()});
 document.addEventListener('sm:manual',async()=>{if(!mine||!onlyMine())return;const my=serial,was=mineKey(mine),r=await searchMine({q:search.value.trim(),category}).catch(()=>null);if(r&&my===serial&&mineKey(r)!==was)load()});
 document.addEventListener('sm:catalog',e=>{if(!e.detail.ready)failed(()=>loadEditableCatalog())});
 skeletons(grid,8);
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
       if(it.mr)li.append(window.SMMR.imageFor(it.mr));else if(it.img)li.append(mk('img',{src:it.img,alt:'',width:44,height:44}));else if(it.icon&&window.SMIconos)li.append(mk('span',{class:'sug-ico',html:window.SMIconos.svg(it.icon,30)}));
       li.append(mk('span',{text:it.label}));if(it.meta)li.append(mk('small',{text:it.meta}));list.append(li);items.push(it);
     }
   }
   const show=items.length>0&&document.activeElement===input;list.hidden=!show;input.setAttribute('aria-expanded',String(show));active=-1;
 }
 function pick(it){close();if(it.mr){input.blur();window.SMMR.showPart(it.mr);return}if(it.plate){usePlate(it.plate);return}if(it.id){input.blur();SM.history.add(input.value.trim());openProduct(it.id);return}if(it.href){location.href=it.href;return}if(it.category)onCategory(it.category);else{SM.history.add(it.value);onPick(it.value)}}
 async function usePlate(p){input.value='';toast('Identificando el vehículo de la patente '+SM.plate.pretty(p)+'…');const r=await SM.identify(p);
   if(!r)return;if(r.found)location.href='tienda.html?vehiculo=1';else SM.openVehicle({note:r.message})}
 const plateOf=q=>{const p=SM.plate.normalize(q);return /^[a-z0-9 .\-·]{6,9}$/i.test(q)&&['nueva','antigua'].includes(SM.plate.kind(p))?p:''};
 async function update(){
   const q=input.value.trim(),nq=SM.deaccent(q).toLowerCase(),groups=[];
   if(!cats.length&&categoryNames.length)cats=window.SMMR?.categories(categoryNames)||categoryNames;
   if(!q){groups.push({title:'Búsquedas recientes',clear:true,items:SM.history.list().slice(0,5).map(v=>({label:v,value:v}))},{title:'Categorías',items:cats.slice(0,8).map(c=>({label:c,category:c,icon:c}))});render(groups);return}
   const p=plateOf(q);if(p)groups.push({title:'¿Es una patente?',items:[{label:'Usar '+SM.plate.pretty(p)+' como mi vehículo',plate:p,icon:'carroceria'}]});
   if(!p)groups.push({title:'Sugerencias',items:SM.searchCandidates(q).slice(1).filter(a=>SM.isTerm(a)&&a!==nq).slice(0,2).map(a=>({label:a,value:a,meta:'Término relacionado',icon:a}))});
   groups.push({title:'Categorías',items:cats.filter(c=>SM.deaccent(c).toLowerCase().includes(nq.slice(0,4))).slice(0,3).map(c=>({label:c,category:c,icon:c}))});
   groups.push({title:'Recientes',items:SM.history.list().filter(h=>SM.deaccent(h).toLowerCase().includes(nq)&&h.toLowerCase()!==q.toLowerCase()).slice(0,2).map(v=>({label:v,value:v}))});
   render(groups);
   if(!live||p||q.length<2)return;const my=++liveSerial,fresh=()=>my===liveSerial&&input.value.trim()===q;
   try{
     const mine=onlyMine();let r=mine?await searchMine({q}):await searchCatalog({q});if(!fresh())return;
     if(!mine&&!r.items.length)for(const a of SM.searchCandidates(q).slice(1)){r=await searchCatalog({q:a});if(!fresh())return;if(r.items.length)break}
     const prods=remember(mine?r.items:listings(r)).slice(0,5).map(x=>x.mr?{label:x.name+' · '+x.mr.brand,meta:'MR '+x.mr.sku,mr:x.mr}:({label:x.name,meta:x.quoteOnly?'A cotizar':money(x.price),img:photoForProduct(x),id:x.id}));
     const quotes={label:'Buscar en repuestos a pedido',icon:'motor',href:'tienda.html?catalogo=repuestos&q='+encodeURIComponent(q)};
   const ask=new URL('index.html',location.href);ask.searchParams.set('repuesto',q.slice(0,120));ask.hash='cotizar';
     if(prods.length)render([...groups.filter(g=>g.title!=='Sugerencias'&&g.title!=='Categorías'&&g.title!=='Recientes'),{title:'Productos',items:[...prods,quotes,...(r.total>5?[{label:'Ver los '+r.total.toLocaleString('es-CL')+' resultados',value:q,icon:'*'}]:[])]},...groups.filter(g=>g.title==='Categorías')]);
     else if(!p)render([{title:'Más opciones',items:[quotes,{label:'Pedir «'+q.slice(0,40)+'» por cotización',href:ask.href,icon:'caja'}]},...groups]);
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
 const SM=window.SM,r=SM.compare.toggle({id:p.id,name:p.name,category:p.category,price:p.price,details:p.details,imagePath:p.imagePath,oem:p.oem||'',stock:p.stock});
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
   const l=SM.compare.list().map(p=>productById(p.id)||{...p,applications:null});SM.track('compare_open',{count:l.length});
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
 const fill=()=>{if(done)return;done=true;loadCategories().then(cats=>{cats=window.SMMR?.categories(cats)||cats;if(!cats.length)return;
   const link=(name,href,label)=>mk('a',{href,html:window.SMIconos?window.SMIconos.svg(name,34):''},mk('span',{text:label||name}));
   box.replaceChildren(link('*','tienda.html','Todo el catálogo'),...cats.map(c=>link(c,'tienda.html?categoria='+encodeURIComponent(c))))}).catch(()=>{done=false})};
 document.addEventListener('sm:menu',fill);$('#catMenuBtn')?.addEventListener('pointerenter',fill,{once:true});
}
function setupCatalogo(){
 document.addEventListener('sm:vehicle',()=>refreshManual());
 refreshManual();setupSheet();setupShowcase();setupSystemShelf();setupStore();setupHeaderSearch();setupCategoryMenu();setupCompare();setupFavorites();
 document.addEventListener('sm:catalog',()=>{for(const box of document.querySelectorAll('[data-accion]')){const p=productById(box.dataset.accion);if(p)paintAction(box,p)}});
}
