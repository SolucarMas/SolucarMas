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
 const tiles=[
   ['Embragues',4,'0007133','embrague'],['Amortiguadores',15,'0000364','amortiguador'],['Filtros',6,'0001671'],
   ['Lubricantes',11,'0021625'],['Empaquetaduras',12,'0001321','empaquetadura'],['Bujías',5,'9945185','bujía'],
   ['Frenos',7,'0033635'],['Iluminación',9,'8002038'],['Baterías',1,'0000708'],['Motor',12,'0009670'],
   ['Eléctricos',3,'0006618'],['Combustible',14,'0014776'],['Carrocería',2,'1701767'],['Accesorios',0,'9960164'],
   ['Selladores y adhesivos',13,'0016871'],['Encendido',5,'0001103'],['Embrague y transmisión',4,'9952300'],['Suspensión y dirección',15,'0018438']
 ];
 const titleCase=t=>t[0].toUpperCase()+t.slice(1);
 const vehicle=()=>window.SM?.vehicle.get(), known=v=>!!(v?.brand&&v?.model);
 const args=v=>known(v)?{make:v.brand,model:window.SMCompat?.modelForSearch(v)||v.model,yr:Number(v.year)||0}:{};
 const carLabel=a=>a[0]+' '+a[1]+' · '+(a[2]===a[3]?a[2]:a[2]+'–'+a[3]);
 const title=p=>p.name+' · '+p.brand;
 const bySku=p=>'MR '+p.sku+' · '+title(p)+(p.spec?' · '+p.spec:'');
 const findFamily=p=>families.find(row=>row[0]===p.family);
 const retailOnly=()=>new URLSearchParams(location.search).get('catalogo')==='compra';
 function categories(names){
   if(retailOnly()||!families)return names;
   return [...new Set([...names,...families.filter(([key])=>!['herramientas','limpieza-y-cuidado-del-vehiculo'].includes(key)).map(t=>t[1])])];
 }
 function bridge(q,n){
   const link=el('mrParts');if(!link)return;
   const extra=q?'&q='+encodeURIComponent(q):'';
   link.href=partUrl+extra;
   el('mrRetail').href='tienda.html?catalogo=compra'+extra;
   el('mrAll').href='tienda.html'+(q?'?q='+encodeURIComponent(q):'');
   el('mrCounter').textContent=Number.isInteger(n)?num(n):'';
 }
 const wrap=p=>({id:'mr-'+p.sku,name:p.name,category:findFamily(p)?.[1]||'Repuestos',price_clp:null,quote_only:true,mr:p});
 async function listing({q='',category='',offset=0,fit=null}={}){
   const filter=families.find(a=>a[1]===category);
   if(retailOnly()||category&&!filter)return {total:0,items:[]};
   const term=[q,fit?.engine].filter(Boolean).join(' ');
   const result=await request({q:term,f:filter?.[0]||'',make:fit?.brand||'',model:window.SMCompat?.modelForSearch(fit)||fit?.model||'',yr:fit?.year||0,off:Math.floor(offset/48)*12});
   if(!Array.isArray(result?.items)||!Number.isInteger(result.total))throw Error('Referencias no disponibles');
   return {total:result.total,items:result.items.map(wrap)};
 }
 function imageFor(p,gallery=false){
   return window.SMImagenMR.image(p,{gallery});
 }
 const score=(a,v)=>window.SMCompat?.matchMR(a,v)?.rank??-100;
 const review=(p,v)=>window.SMCompat?.reviewMR(p,v)||{kind:'neutral',text:'Ver ficha',hint:'Solicita una revisión al cotizar.'};
 const cards=new WeakMap();
 const sources={
   P018472:'https://www.mercadolibre.cl/filtro-aceite-para-hyundai-elantra-1600-gamma-ad-g4-16-2020/up/MLCU3048677524',
   KU0004P:'https://www.mercadolibre.cl/pastillas-freno-para-hyundai-elantra-1600-traseras-16-2018/up/MLCU365041894'
 };
 function renderEvidence(p,answer,st,v){
   const rows=window.SMCompat?.fitDetails(st,v)||[];
   if(rows.length){
     const evidence=element('dl','mr-evidence');
     for(const [key,value,kind] of rows){
       const row=element('div');row.dataset.kind=kind;
       row.append(element('dt','',key),element('dd','',(kind==='ok'?'✓ ':kind==='bad'?'✕ ':'• ')+value));
       evidence.append(row);
     }
     answer.append(evidence);
   }
   if(st.app){
     answer.append(element('small','','Ficha MR · '+carLabel(st.app)));
     if(sources[p.sku]&&st.app[0]==='Hyundai'&&st.app[1].includes('ELANTRA 1600 GAMMA AD G4FG')){
       const src=element('a','enlace','Ver aplicación publicada ↗');src.href=sources[p.sku];
       src.target='_blank';src.rel='noopener noreferrer';answer.append(src);
     }
   }
   if(typeof manualEvidence==='function')manualEvidence(answer,st);
 }
 function engineForm(p,v,assistant,answer){
   const form=element('form','mr-engine'),label=element('label','','Código de tu motor');
   const input=element('input');input.autocomplete='off';input.maxLength=9;input.placeholder='Código corto';input.spellcheck=false;
   label.append(input);
   const test=element('button','button button-outline','Comprobar');test.type='submit';
   const status=element('p','mr-engine-status');status.setAttribute('role','status');
   const help=element('small','','Usa el código de la etiqueta del motor o de su documentación. Evita ingresar el número de serie.');
   form.append(label,test,help,status);assistant.append(form);
   const initial=review(p,v);
   const show=s=>{
     answer.dataset.kind=s.kind;answer.replaceChildren(element('strong','',s.text),element('p','',s.hint));
     renderEvidence(p,answer,s,v);
   };
   input.addEventListener('input',()=>{status.replaceChildren();show(initial)});
   form.addEventListener('submit',event=>{
     event.preventDefault();
     const result=window.SMCompat.compareEngine(p,v,input.value);
     if(result.error){show(initial);status.textContent=result.error;return}
     const s=result.state;
     answer.dataset.kind=s.kind;answer.replaceChildren(element('strong','',s.text),element('p','',s.hint));
     renderEvidence(p,answer,s,result.vehicle);
     status.replaceChildren(element('span','','Motor '+result.code+' comprobado para esta consulta. '));
     if(window.SM?.vehicle?.set)status.append(button('Usar este motor en mi vehículo','enlace',()=>{
       if(form.isConnected)window.SM.vehicle.set(result.vehicle);
     }));
   });
 }
 function findOptions(p,v,assistant,d){
   const block=element('div','mr-other'),all=element('a','enlace','Ver repuestos para mi modelo y año');
   all.href=partUrl+'&vehiculo=1';block.append(all);assistant.append(block);
   if(!v.year)return;
   // Sólo la búsqueda pública de la propia tienda, nunca datos de identificación.
   request({q:p.name,f:p.family,...args(v),off:0}).then(result=>{
     if(!block.isConnected||!d.open||!Array.isArray(result?.items))return;
     const matches=result.items.map(item=>[item,window.SMCompat?.alternative(p,item,v)])
       .filter(([,s])=>s).sort((a,b)=>Number(b[1].kind==='ok')-Number(a[1].kind==='ok')).slice(0,2);
     if(!matches.length)return;
     block.replaceChildren(element('strong','','Otras opciones para tu modelo'));
     for(const [item,state] of matches){
       const link=button('','mr-candidate',()=>{d.close();showPart(item)});
       link.append(element('span','',item.brand+' · MR '+item.sku),element('small','',state.text+' ›'));
       block.append(link);
     }
     block.append(all);
   }).catch(()=>{ /* El enlace permite reintentar en el catálogo. */ });
 }
 function showPart(p){
   const d=element('dialog','sm2-dialog mr-detail');
   d.setAttribute('aria-labelledby','mrPartName');
   const head=element('div','sm2-dialog-head'),h=element('h2','',p.name);h.id='mrPartName';
   head.append(h,button('Cerrar','enlace',()=>d.close()));d.append(head);
   const picture=element('div','mr-large');
   picture.append(imageFor(p,true));d.append(picture);
   d.append(element('strong','',p.brand+' · MR '+p.sku),element('p','mr-muted',[findFamily(p)?.[1],p.spec].filter(Boolean).join(' · ')));
   const assistant=element('section','mr-assistant'),appsBlock=element('details','mr-apps');
   assistant.setAttribute('aria-label','Compatibilidad con mi vehículo');
   d.append(assistant,appsBlock,quote(bySku(p)),element('p','mr-muted','Fuente · Mundo Repuestos. Al cotizar, Solucar Más revisará la pieza, el precio y la disponibilidad.'));
   function update(){
     const v=vehicle(),st=review(p,v),active=known(v);
     const heading=element('div','fit-cabecera');
     heading.append(element('strong','','¿Le sirve a tu vehículo?'),element('span','fit-ia','Asistente IA'));
     const answer=element('div','mr-answer');answer.dataset.kind=st.kind;answer.setAttribute('role','status');
     answer.append(element('strong','',st.text),element('p','',st.hint));
     renderEvidence(p,answer,st,v);
     assistant.replaceChildren(heading);
     if(active)assistant.append(element('p','mr-vehicle',window.SM.vehicle.label(v)));
     assistant.append(answer);
     if(st.engines?.length&&!st.manualBusy&&!st.manual)engineForm(p,v,assistant,answer);
     if(active&&!st.manualBusy&&(st.kind==='unknown'||st.kind==='bad'||st.level==='revision'))findOptions(p,v,assistant,d);
     const question=st.manual?.question||(!st.manual&&!st.manualBusy&&active&&st.kind!=='bad'?window.SMCompat?.partQuestion(p):null);
     if(question){
       const box=element('div','fit-opciones'),feedback=element('p','fit-respuesta');feedback.hidden=true;
       feedback.setAttribute('role','status');
       for(const choice of question.choices){
         const b=button(choice,'',()=>{
           for(const option of box.children)option.setAttribute('aria-pressed',String(option===b));
           const [level,message]=question.compare(choice);
           feedback.hidden=false;feedback.dataset.estado=level;feedback.textContent=message;
         });
         b.setAttribute('aria-pressed','false');box.append(b);
       }
       assistant.append(element('strong','',question.label),box,feedback);
     }
     const controls=element('div','mr-actions');
     if(window.SM){
       controls.append(button(active?'Completar o editar datos':'Ingresar patente',active?'enlace':'button button-primary',()=>window.SM.openVehicle({manual:active})));
       controls.append(button(active?'Cambiar vehículo':'Ingresar datos a mano','enlace',()=>window.SM.openVehicle({manual:!active})));
     }
     assistant.append(controls);
     const apps=(p.applications||[]).slice().sort((a,b)=>score(b,v)-score(a,v));
     const ul=element('ul','mr-cars');
     for(const a of apps)ul.append(element('li',a===st.app&&st.kind==='ok'?'mr-same':'',carLabel(a)));
     appsBlock.replaceChildren(element('summary','',apps.length?'Vehículos en la ficha ('+num(apps.length)+')':'Aplicaciones por confirmar'));
     if(apps.length)appsBlock.append(ul);
   }
   update();
   const events=['sm:vehicle','sm:manual'];
   for(const event of events)document.addEventListener(event,update);
   d.addEventListener('close',()=>{for(const event of events)document.removeEventListener(event,update);d.remove()},{once:true});
   document.body.append(d);d.showModal();
 }
 function paintCard(btn,p,v){
   const st=review(p,v);
   btn.textContent=st.text;btn.dataset.kind=st.kind;btn.title=st.hint;
   btn.setAttribute('aria-label',st.text+' · '+bySku(p));
 }
 function repaint(){
   const v=vehicle();
   for(const btn of document.querySelectorAll('.mr-item .mr-more')){
     const p=cards.get(btn);if(p)paintCard(btn,p,v);
   }
 }
 document.addEventListener('sm:manual',repaint);
 document.addEventListener('sm:vehicle',repaint);
 function card(p,v,level='h3',standalone=false){
   const apps=p.applications||[],match=review(p,v).app;
   const item=element('article','celda product-card mr-item');item.dataset.id='mr-'+p.sku;
   const photo=element('div','celda-foto mr-pic');
   photo.append(imageFor(p));
   const data=element('div','celda-datos'),name=element(level,'celda-titulo');
   const titleBtn=button(p.name,'celda-nombre',()=>showPart(p));
   titleBtn.setAttribute('aria-label','Ver ficha de '+bySku(p));name.append(titleBtn);
   data.append(element('p','celda-categoria',p.brand+' · MR '+p.sku),name);
   if(p.spec)data.append(element('p','celda-codigo',p.spec));
   if(standalone&&apps.length){
     if(match||!known(v))data.append(element('p','mr-car-line',carLabel(match||apps[0])));
   }
   const state=element('div','celda-estado');
   const tag=button('','celda-compat mr-more',()=>showPart(p));cards.set(tag,p);paintCard(tag,p,v);state.append(tag);
   data.append(state);
   const foot=element('div','celda-pie'), action=element('div','celda-accion');
   const link=quote(bySku(p),'Cotizar');link.className='button button-outline accion-cotizar';
   link.setAttribute('aria-label','Cotizar '+bySku(p));action.append(link);
   foot.append(element('strong','celda-precio es-consulta','A pedido'),action);item.append(photo,data,foot);
   return item;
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
   el('mrNav').hidden=false;el(enabled?'mrParts':retailOnly()?'mrRetail':'mrAll').setAttribute('aria-current','page');
   if(!enabled)return false;
   const input=el('storeSearch'),family=el('mrFamily'),only=el('mrOnly'),grid=el('mrGrid'),status=el('mrStatus'),next=el('mrNext'),expand=el('mrExpand');
   document.querySelector('.tienda-cabeza').hidden=true;document.querySelector('.tienda-cuerpo').hidden=true;
   el('mrCar').append(document.querySelector('[data-sm-vehicle-bar]'));el('mrPanel').hidden=false;
   document.querySelector('#catalogo').setAttribute('aria-labelledby','mrTitle');
   input.value=(params.get('q')||'').slice(0,100);input.placeholder='Busca repuesto, código o modelo';
   for(const [key,label] of families)family.add(new Option(label,key));
   family.value=families.some(a=>a[0]===params.get('familia'))?params.get('familia'):'';
   only.checked=onlyMine();
   let serial=0,timer,offset=0,expanded=false;
   const renderIndex=indexTopics(family);
   const focusResults=()=>{el('mrResults').focus({preventScroll:true});el('mrResults').scrollIntoView({block:'start'})};
   const drawTiles=()=>{
     const nodes=tiles.slice(0,expanded?tiles.length:6).map(([name,i,sku,q=''])=>{
       const [slug]=families[i];
       const b=button('','mr-tile',()=>{family.value=slug;input.value=q;load();focusResults()});
       b.setAttribute('aria-pressed',String(family.value===slug&&input.value===q));
       const art=element('span','mr-photo');art.setAttribute('aria-hidden','true');
       art.append(imageFor({sku,name,brand:'Mundo Repuestos'}));
       b.append(art,element('span','mr-label',name));return b;
     });el('mrTiles').replaceChildren(...nodes);
     expand.setAttribute('aria-expanded',String(expanded));expand.textContent=expanded?'Ver menos categorías':'Ver las '+tiles.length+' categorías';
   };
   function sync(q,v){
     only.checked=onlyMine();
     el('mrMatches').hidden=!known(v);
     bridge(q);
     el('mrReset').hidden=!q&&!family.value;
     const label=family.value?family.selectedOptions[0].textContent:only.checked?'Repuestos para tu vehículo':'Todas las referencias';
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
     if(only.checked){
       const r=await searchMine({q,category:family.value?family.selectedOptions[0].textContent:'',partsOnly:true});if(ticket!==serial)return;
       grid.replaceChildren(...mineNodes(r,{card:p=>card(p.mr,v,'h3',true),q:q||(family.value?family.selectedOptions[0].textContent:'')}));
       el('mrCounter').textContent=num(r.parts);next.hidden=true;
       status.textContent=(r.parts===1?'1 repuesto':num(r.parts)+' repuestos')+' para '+carName()+'.'+(r.partial?' '+r.partial:'');
       return;
     }
     const result=await request({q,f:family.value,off:offset});
       if(ticket!==serial)return;
       const {total,items}=result;
       if(!Array.isArray(items)||!Number.isInteger(total))throw Error();
       const cards=items.map(p=>card(p,v,'h3',true));grid.append(...cards);offset+=cards.length;
       el('mrCounter').textContent=num(total);next.hidden=offset>=total||!items.length;
       status.textContent=total?'Mostrando '+num(offset)+' de '+num(total)+(total===1?' referencia':' referencias'):'Sin fichas para estos filtros. Podemos buscar el repuesto por encargo.';
       if(!total){const box=element('div','mr-empty');box.append(quote([q,family.value?family.selectedOptions[0].textContent:''].filter(Boolean).join(' · '),'Cotizar por patente'));grid.append(box)}
       if(more)cards[0]?.querySelector('button')?.focus();
     }catch{
       if(ticket!==serial)return;
       status.textContent='No pudimos cargar las referencias. ';
       status.append(button('Reintentar','enlace',()=>load(more)));
     }finally{if(ticket===serial){grid.setAttribute('aria-busy','false');next.disabled=false}}
   }
   expand.addEventListener('click',()=>{expanded=!expanded;drawTiles()});
   family.addEventListener('change',()=>{input.value='';load()});only.addEventListener('change',()=>changeMode(!only.checked));
   document.addEventListener('sm:vehicle',()=>{family.value='';load()});
   document.addEventListener('sm:modo',()=>load());
   document.addEventListener('sm:manual',()=>{if(only.checked)load()});
   next.addEventListener('click',()=>load(true));
   el('mrReset').addEventListener('click',()=>{input.value='';family.value='';load()});
   input.addEventListener('input',()=>{clearTimeout(timer);++serial;family.value='';timer=setTimeout(()=>load(),290)});
   input.form.addEventListener('submit',e=>{e.preventDefault();input.blur();load();focusResults()});
   load();if(input.value||family.value)requestAnimationFrame(focusResults);
   return true;
 }
 // Una página de fichas del proveedor, con la misma forma que usa el catálogo.
 async function parts({q='',f='',make='',model='',yr=0,off=0}={}){
   const r=await request({q,f,make,model,yr,off});
   if(!Array.isArray(r?.items)||!Number.isInteger(r.total))throw Error('Referencias no disponibles');
   return {total:r.total,items:r.items.map(wrap)};
 }
 return {PAGE:12,parts,start,bridge,listing,card,showPart,categories,retailOnly,imageFor};
})();
