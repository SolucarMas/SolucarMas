/* Referencias externas. La cotización usa el formulario de Solucar y nunca pasa al carro. */
'use strict';
window.SMMR = (()=>{
 const families=window.SMFamiliasMR, el=id=>document.getElementById(id);
 const element=(tag,css='',text='')=>{const e=document.createElement(tag);e.className=css;e.textContent=text;return e};
 const clean=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const num=n=>n.toLocaleString('es-CL'), partUrl='tienda.html?catalogo=repuestos';
 const request=p=>catalogRequest('rpc/sm_mr_search',p);
 const button=(txt,cls,fn)=>{const b=element('button',cls,txt);b.type='button';b.addEventListener('click',fn);return b};
 const quote=(txt,label='Cotizar este repuesto')=>{const a=element('a','button button-primary',label);a.href='index.html?repuesto='+encodeURIComponent(txt.slice(0,160))+'#cotizar';return a};
 const tiles=[['Embragues',4,'embrague'],['Amortiguadores',15,'amortiguador'],['Filtros',6],['Lubricantes',11],['Empaquetaduras',12,'empaquetadura',4],['Bujías',5,'bujía'],['Frenos',7],['Iluminación',9],['Baterías',1],['Motor',12],['Eléctricos',3],['Combustible',14],['Carrocería',2],['Accesorios',0],['Limpieza',10],['Herramientas',8]];
 const titleCase=t=>t[0].toUpperCase()+t.slice(1);
 const vehicle=()=>window.SM?.vehicle.get(), known=v=>!!(v?.brand&&v?.model);
 const args=v=>known(v)?{make:v.brand,model:v.model,yr:Number(v.year)||0}:{};
 function matches(a,v){
   return known(v)&&clean(a[0])===clean(v.brand)&&(' '+clean(a[1])+' ').includes(' '+clean(v.model)+' ')&&(!v.year||(a[2]<=v.year&&v.year<=a[3]));
 }
 const carLabel=a=>a[0]+' '+a[1]+' · '+(a[2]===a[3]?a[2]:a[2]+'–'+a[3]);
 const title=p=>p.name+' · '+p.brand;
 const bySku=p=>'MR '+p.sku+' · '+title(p)+(p.spec?' · '+p.spec:'');
 const findFamily=p=>families.find(row=>row[0]===p.family);
 let bridgeSerial=0;
 async function bridge(q){
   const a=el('mrBridge');if(!a)return;
   const key=++bridgeSerial, url=partUrl+(q?'&q='+encodeURIComponent(q):'');
   el('mrParts').href=url;a.href=url;a.hidden=!q;el('mrCounter').textContent='';
   if(q)a.textContent='Buscar «'+q+'» en repuestos a pedido →';
   try{
     const {total}=await request({q});if(key!==bridgeSerial)return;
     el('mrCounter').textContent=num(total);
     if(q&&total)a.textContent='Ver '+num(total)+(total===1?' referencia':' referencias')+' a pedido para «'+q+'» →';
   }catch{/* La búsqueda de productos de venta sigue disponible sin este servicio. */}
 }
 function open(p,apps,v){
   const d=element('dialog','sm2-dialog mr-detail');
   d.setAttribute('aria-labelledby','mrPartName');
   const head=element('div','sm2-dialog-head'), h=element('h2','',p.name);h.id='mrPartName';
   head.append(h,button('Cerrar','enlace',()=>d.close()));d.append(head);
   d.append(element('strong','',p.brand+' · MR '+p.sku),element('p','mr-muted',[findFamily(p)?.[1],p.spec].filter(Boolean).join(' · ')));
   const n=apps.filter(a=>matches(a,v)).length;
   if(known(v))d.append(element('p','mr-info',n?'Hay coincidencia con los datos generales de tu vehículo. Verifica motor, versión y código de pieza antes de pedirlo.':'No encontramos tu vehículo entre las aplicaciones registradas. Podemos revisar el código al cotizar.'));
   d.append(element('h3','',apps.length?'Vehículos de referencia ('+num(apps.length)+')':'Aplicaciones por confirmar'));
   const ul=element('ul','mr-cars');
   for(const app of apps)ul.append(element('li',matches(app,v)?'mr-same':'',carLabel(app)));
   if(apps.length)d.append(ul);
   d.append(element('p','mr-muted','Fuente · Mundo Repuestos. Solucar Más confirmará compatibilidad, precio y disponibilidad.'),quote(bySku(p)));
   d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
 }
 function card(p,v){
   const apps=(p.applications||[]).slice().sort((a,b)=>Number(matches(b,v))-Number(matches(a,v)));
   const item=element('article','mr-card'), top=element('div','mr-head'),icon=element('span','mr-icon');
   icon.setAttribute('aria-hidden','true');
   if(window.SMIconos)icon.innerHTML=window.SMIconos.svg(findFamily(p)?.[1]||'caja',34);
   top.append(icon,element('span','','MR '+p.sku));
   const info=element('div','mr-summary');info.append(element('span','mr-brand',p.brand),element('h3','',p.name));
   if(p.spec)info.append(element('p','mr-spec',p.spec));
   item.append(top,info);
   if(apps.length){
     const label=matches(apps[0],v)?'Modelo coincidente · por verificar':'Vehículo de referencia';
     const car=element('div','mr-example');car.append(element('small','',label),element('p','',carLabel(apps[0])));item.append(car);
   }
   const detail=button(apps.length>1?'Ver ficha y '+num(apps.length)+' aplicaciones':'Ver ficha','enlace mr-open',()=>open(p,apps,v));
   detail.setAttribute('aria-label','Ver ficha de '+bySku(p));
   item.append(detail,quote(bySku(p),'Solicitar cotización'));return item;
 }
 function indexTopics(family){
   const panel=el('mrIndex'), target=el('mrTopics'), filter=el('mrType');let data;
   function render(){
     if(!data)return;target.replaceChildren();
     const q=clean(filter.value).split(' ').filter(Boolean);
     families.forEach(([key,label],i)=>{
       if(family.value&&family.value!==key)return;
       const items=data[i].filter(s=>q.every(w=>clean(s+' '+label).includes(w)));
       if(!items.length)return;
       const block=element('details');block.open=!!filter.value||!!family.value;block.append(element('summary','',label+' ('+items.length+')'));
       for(const s of items){const a=quote(titleCase(s)+' · '+label,titleCase(s));a.className='mr-topic';a.setAttribute('aria-label','Cotizar '+s);block.append(a)}
       target.append(block);
     });
     if(!target.children.length)target.append(quote(filter.value.trim()||family.selectedOptions[0].textContent,'Cotizar por descripción'));
   }
   panel.addEventListener('toggle',async()=>{
     if(!panel.open)return;
     if(!data){
       target.textContent='Cargando tipos de pieza…';
       try{const r=await fetch('rubros-mr.json?v=1');if(!r.ok)throw Error();data=await r.json()}
       catch{target.replaceChildren(quote('','Solicitar una cotización'));return}
     }
     render();
   });
   filter.addEventListener('input',render);return render;
 }
 function start(){
   if(!el('mrPanel')||!families)return false;
   const params=new URLSearchParams(location.search),enabled=params.get('catalogo')==='repuestos'&&!params.has('producto');
   el('mrNav').hidden=false;el(enabled?'mrParts':'mrRetail').setAttribute('aria-current','page');
   if(!enabled)return false;
   const input=el('storeSearch'),family=el('mrFamily'),only=el('mrOnly'),grid=el('mrGrid'),status=el('mrStatus'),next=el('mrNext'),expand=el('mrExpand');
   document.querySelector('.tienda-cabeza').hidden=true;document.querySelector('.tienda-cuerpo').hidden=true;
   el('mrCar').append(document.querySelector('[data-sm-vehicle-bar]'));el('mrPanel').hidden=false;
   document.querySelector('#catalogo').setAttribute('aria-labelledby','mrTitle');
   input.value=(params.get('q')||'').slice(0,100);input.placeholder='Busca repuesto, código o modelo';
   for(const [key,label] of families)family.add(new Option(label,key));
   family.value=families.some(a=>a[0]===params.get('familia'))?params.get('familia'):'';
   only.checked=params.get('vehiculo')==='1'&&known(vehicle());
   let serial=0,timer,offset=0,expanded=false;
   const renderIndex=indexTopics(family);
   const focusResults=()=>{el('mrResults').focus({preventScroll:true});el('mrResults').scrollIntoView({block:'start'})};
   const drawTiles=()=>{
     const nodes=tiles.slice(0,expanded?tiles.length:6).map(([name,i,q='',pic])=>{
       const [slug,,picture]=families[i],idx=pic??picture;
       const b=button('','mr-tile',()=>{family.value=slug;input.value=q;load();focusResults()});
       b.setAttribute('aria-pressed',String(family.value===slug&&input.value===q));
       const art=element('span','mr-photo');art.setAttribute('aria-hidden','true');
       art.style.backgroundPosition=(idx%4*100/3)+'% '+(Math.floor(idx/4)*100/3)+'%';
       b.append(art,element('span','mr-label',name));return b;
     });el('mrTiles').replaceChildren(...nodes);
     expand.setAttribute('aria-expanded',String(expanded));expand.textContent=expanded?'Ver menos categorías':'Ver las 16 categorías';
   };
   function sync(q,v){
     if(!known(v))only.checked=false;
     el('mrMatches').hidden=!known(v);
     el('mrRetail').href='tienda.html'+(q?'?q='+encodeURIComponent(q):'');
     el('mrReset').hidden=!q&&!family.value&&!only.checked;
     const label=family.value?family.selectedOptions[0].textContent:'Todas las referencias';
     el('mrResultTitle').textContent=q?'Resultados para «'+q+'»':label;
     const url=new URL(partUrl,location.href);
     if(q)url.searchParams.set('q',q);if(family.value)url.searchParams.set('familia',family.value);
     if(only.checked)url.searchParams.set('vehiculo','1');
     history.replaceState(null,'',url.pathname+url.search);
     drawTiles();renderIndex();
   }
   async function load(more=false){
     clearTimeout(timer);
     const ticket=++serial,q=input.value.trim(),v=vehicle();
     if(!more){offset=0;sync(q,v);grid.replaceChildren();next.hidden=true}
     grid.setAttribute('aria-busy','true');status.textContent='Buscando referencias…';next.disabled=true;
     try{
       const result=await request({q,f:family.value,...(only.checked?args(v):{}),off:offset});
       if(ticket!==serial)return;
       const {total,items}=result;
       if(!Array.isArray(items)||!Number.isInteger(total))throw Error();
       const cards=items.map(p=>card(p,v));grid.append(...cards);offset+=cards.length;
       el('mrCounter').textContent=num(total);next.hidden=offset>=total||!items.length;
       status.textContent=total?'Mostrando '+num(offset)+' de '+num(total)+(total===1?' referencia':' referencias')+(only.checked?' · Coincidencias orientativas por vehículo':''):'Sin fichas para estos filtros. Podemos buscar el repuesto por encargo.';
       if(!total){const box=element('div','mr-empty');box.append(quote([q,family.value?family.selectedOptions[0].textContent:''].filter(Boolean).join(' · '),'Cotizar por patente'));grid.append(box)}
       if(more)cards[0]?.querySelector('button')?.focus();
     }catch{
       if(ticket!==serial)return;
       status.textContent='No pudimos cargar las referencias. ';
       status.append(button('Reintentar','enlace',()=>load(more)));
     }finally{if(ticket===serial){grid.setAttribute('aria-busy','false');next.disabled=false}}
   }
   expand.addEventListener('click',()=>{expanded=!expanded;drawTiles()});
   family.addEventListener('change',()=>{input.value='';load()});only.addEventListener('change',()=>load());
   document.addEventListener('sm:vehicle',()=>{only.checked=known(vehicle());load()});
   next.addEventListener('click',()=>load(true));
   el('mrReset').addEventListener('click',()=>{input.value='';family.value='';only.checked=false;load()});
   input.addEventListener('input',()=>{clearTimeout(timer);++serial;family.value='';timer=setTimeout(()=>load(),290)});
   input.form.addEventListener('submit',e=>{e.preventDefault();input.blur();load();focusResults()});
   load();if(input.value||family.value)requestAnimationFrame(focusResults);
   return true;
 }
 return {start,bridge};
})();
