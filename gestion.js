'use strict';
(async()=>{
 const $=s=>document.querySelector(s), cfg=window.SOLUCAR_AUTH_CONFIG||{}, notice=$('#notice'), root=$('#content');
 if(!window.supabase||!cfg.url||!cfg.publishableKey){notice.textContent='No se encontró la configuración pública de Supabase.';return;}
 const db=window.supabase.createClient(cfg.url,cfg.publishableKey), money=n=>Number(n||0).toLocaleString('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0});
 const stages=['Pago recibido','En preparación','Listo para despacho','Despachado','Entregado','Entrega no concretada'];
 const mods={summary:'Resumen',orders:'Despachos y ventas',products:'Inventario y compatibilidad',customers:'Clientes',cases:'Cambios y garantías',coupons:'Cupones',audit:'Auditoría',settings:'Configuración'};
 let module='summary',offset=0,serial=0,rows=[];
 const E=(tag,t,cls)=>{const n=document.createElement(tag);if(t!=null)n.textContent=String(t);if(cls)n.className=cls;return n};
 const msg=(t,err=false)=>{notice.textContent=t;notice.className=err?'error':'status'};
 const button=(t,fn,primary=false)=>{const b=E('button',t,primary?'primary':'');b.type='button';b.addEventListener('click',async()=>{b.disabled=true;try{await fn();}catch(e){msg(e.message||'Error al procesar la operación.',true);}finally{b.disabled=false;}});return b;};
 const card=(title)=>{const c=E('section',null,'card');if(title)c.append(E('h2',title));return c;};
 const field=(name,key,value='',type='text',opts={})=>{const l=E('label',name,'field'),n=E(type==='textarea'?'textarea':type==='select'?'select':'input');if(type==='select'){for(const v of opts.values||[]) {const op=E('option',v);op.value=v;n.append(op);} }else if(type!=='textarea')n.type=type;n.name=key;if(type==='checkbox')n.checked=!!value;else if(type!=='file')n.value=value??'';if(opts.required)n.required=true;for(const k of ['min','max','step','maxLength','accept','placeholder'])if(opts[k]!=null)n[k]=opts[k];l.append(n);return l;};
 const grid=(...nodes)=>{const g=E('div',null,'grid');g.append(...nodes);return g;};
 const row=(...nodes)=>{const g=E('div',null,'row');g.append(...nodes);return g;};
 const details=(title,...nodes)=>{const d=E('details');d.append(E('summary',title),...nodes);return d;};
 const form=(fields,label,save)=>{const f=E('form'),b=E('button',label,'primary');b.type='submit';f.append(...fields,b);f.addEventListener('submit',async e=>{e.preventDefault();if(!f.reportValidity())return;b.disabled=true;try{const vals=Object.fromEntries(new FormData(f));for(const c of f.querySelectorAll('input[type=checkbox]'))if(c.name)vals[c.name]=c.checked;await save(vals);msg('Cambios guardados.');await load();}catch(e){msg(e.message||'No se guardaron los cambios.',true);}finally{b.disabled=false;}});return f;};
 async function rpc(name,args){const {data,error}=await db.rpc(name,args);if(error)throw Error(error.message);return data;}
 async function write(action,data){return rpc('sm_ops_write',{p_action:action,p_data:data});}
 const date=v=>v?new Date(v).toLocaleString('es-CL',{timeZone:'America/Santiago'}):'Sin registro';
 const address=o=>{const c=o.customer||{};return c.calle&&c.numero?[c.calle,c.numero,c.unidad,c.comuna,c.region,'Chile'].filter(Boolean).join(', '):''};
 const external=(label,url)=>{const a=E('a',label,'btn');a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;};
 function printLabel(o){const w=window.open('','_blank','width=600,height=600');if(!w)throw Error('Autoriza ventanas emergentes para imprimir.');w.opener=null;const d=w.document;d.title='Etiqueta de despacho';const main=d.createElement('main');main.style.cssText='font:18px Arial;padding:24px;border:2px solid #111;max-width:420px;overflow-wrap:anywhere';for(const [tag,text] of [['h1','SOLUCAR MÁS'],['h2',o.buy_order],['p',o.customer?.receptor||o.customer?.nombre||''],['p',address(o)||'Dirección pendiente de confirmar'],['p',o.customer?.telefono||''],['p','Bultos / contenido: '+(o.items||[]).map(i=>`${i.cantidad} × ${i.nombre}`).join(', ')]]){const el=d.createElement(tag);el.textContent=text;main.append(el);}d.body.append(main);w.focus();w.print();}
 function summary(d){const g=grid();for(const [title,value] of [['Ventas confirmadas',d.sales],['Ventas con entrega incluida',money(d.revenue)],['Por preparar',d.preparing],['Listos para despacho',d.ready],['En reparto',d.out],['Entregados (histórico)',d.delivered],['Entrega no concretada',d.failed],['Productos visibles con stock bajo o desconocido',d.low_stock],['Incidencias abiertas',d.open_cases]]){const c=card();c.append(E('small',title),E('p',value,'metric'));g.append(c);}root.append(g);const c=card('Control de rentabilidad');c.append(E('p','Ingresos menos costos actuales de productos: '+(Number(d.missing_cost)>0?'No calculable (faltan '+d.missing_cost+' líneas con costo).':money(Number(d.revenue)-Number(d.estimated_cost)))),E('p','Estimación histórica usando costos actuales; no es utilidad contable, no considera impuestos, devoluciones, comisiones ni reparto.'));root.append(c);}
 function packageEditor(product,profile){
   const p=profile||{};
   const measured=p.size==='medidas';
   const state=p.size==='excluido'?'Sin envío':measured?(p.verified?'Verificado':'Referencial'):'Por completar';
   const props={min:0.1,max:300,step:0.1};
   const mode=field('Envío por Blue Express','size',p.size||'pendiente','select',{values:['pendiente','medidas','excluido']});
   const select=mode.querySelector('select');
   ['Pendiente de medidas','Calcular con las medidas del paquete','No enviar por Blue Express'].forEach((text,i)=>select.options[i].textContent=text);
   const fields=grid(field('Largo (cm)','length_cm',p.length_cm,'number',props),
     field('Ancho (cm)','width_cm',p.width_cm,'number',props),
     field('Alto (cm)','height_cm',p.height_cm,'number',props),
     field('Peso (kg)','kg',p.grams?p.grams/1000:'','number',{min:0.001,max:100,step:0.001}));
   const verified=field('Medí y pesé el producto embalado','verified',p.verified,'checkbox');
   const check=verified.querySelector('input');
   const preview=E('p',null,'muted');preview.setAttribute('aria-live','polite');
   const hint=E('p','Mide el paquete cerrado. Mientras la casilla esté desmarcada, la ficha mostrará medidas referenciales. Verifica que el repuesto sea apto para este transporte.');
   function update(){
     const editing=select.value!=='pendiente', blue=select.value==='medidas';
     fields.hidden=verified.hidden=!editing;
     for(const n of fields.querySelectorAll('input')){n.required=blue;n.disabled=!editing;}
     const [l,w,h,kg]=Array.from(fields.querySelectorAll('input'),n=>n.valueAsNumber);
     const g=Math.max(Math.round(kg*1000),Math.ceil(l*w*h)/4);
     const size=g<=500?'XS':g<=3000?'S':g<=6000?'M':g<=20000?'L':'Fuera de talla';
     preview.textContent=editing&&g>0?(blue?'Talla '+size+' · ':'')+'Peso para tarifa '+(Math.ceil(g)/1000).toLocaleString('es-CL')+' kg · '+(check.checked?'Verificado':'Referencial'):'';
   }
   select.addEventListener('change',update);check.addEventListener('change',update);
   fields.addEventListener('input',()=>{check.checked=false;update();});update();
   const summary=measured?' · '+[p.length_cm,p.width_cm,p.height_cm].join(' × ')+' cm · '+(p.grams/1000).toLocaleString('es-CL')+' kg':'';
   return details('Embalaje · '+state+summary,hint,form([mode,fields,verified,preview],'Guardar embalaje',async v=>{
     const dims=[v.length_cm,v.width_cm,v.height_cm,v.kg].map(Number);
     const full=dims.every(n=>n>0);
     if(!full&&(dims.some(n=>n>0)||v.size==='medidas'))throw Error('Completa largo, ancho, alto y peso.');
     const grams=full?Math.round(dims[3]*1000):null;
     if(v.size==='medidas'&&(grams>20000||Math.ceil(dims[0]*dims[1]*dims[2])>80000))throw Error('El paquete supera la talla L. Selecciona «No enviar por Blue Express» y guarda.');
     const data={product_id:product.id,size:v.size,grams,length_cm:full?dims[0]:null,width_cm:full?dims[1]:null,height_cm:full?dims[2]:null,verified:full&&check.checked};
     const {error}=await db.from('sm_blue_packages').upsert(data).select('product_id').single();
     if(error)throw Error('No se guardó el embalaje. '+error.message);
   }));
 }
 function deliveryConfig(config,d){
   const c=card('Retiro y envíos de Blue Express');
   const arr=(v)=>[...new Set(v.split('\n').map(t=>t.trim()).filter(Boolean))];
   const allowed=d.communes||[];
   c.append(E('p','La dirección exacta de retiro va en el correo de compra aprobada. Antes de pagar solo se muestra la comuna. Si dejas el campo vacío, el retiro se coordina por WhatsApp.'),
   E('p','Confirma la comuna donde entregas los paquetes a Blue Express y la zona tarifaria de cada comuna de la RM. Para las demás regiones se usa el tarifario PYME. Registra cada embalaje en Inventario y compatibilidad.'),
   external('Ver tarifario de Blue Express ↗','https://www.blue.cl/docs/enviar/tarifario-pyme.pdf'),
   form([field('Dirección y horario de retiro','pickup',config.pickup,'textarea',{maxLength:240}),
    field('Comuna de origen de Blue Express','origin',config.origin,'select',{values:['',...allowed]}),
    grid(field('Zona Santiago · una comuna por línea','santiago',config.rm_santiago.join('\n'),'textarea'),field('Zona Centro de la RM · una comuna por línea','centro',config.rm_centro.join('\n'),'textarea'))],
   'Guardar retiro y envíos',async v=>{
      const rm_santiago=arr(v.santiago),rm_centro=arr(v.centro);
      if([...rm_santiago,...rm_centro].some(t=>!allowed.includes(t)))throw Error('Revisa los nombres y tildes de las comunas.');
      if(rm_santiago.some(t=>rm_centro.includes(t)))throw Error('Una comuna no puede pertenecer a dos zonas.');
      const {error}=await db.from('sm_delivery_config').update({pickup:v.pickup.trim(),origin:v.origin,rm_santiago,rm_centro}).eq('id',true).select('id').single();
      if(error)throw Error('No se guardaron los datos de entrega. '+error.message);
   }));root.append(c);
 }
 function settings(d,config){if(config)deliveryConfig(config,d);const c=card('Cobertura y condiciones de entrega');c.append(E('p','El despacho de Solucar Más cuesta $3.990 en la RM. Antes de las 12:00 entregamos hoy y desde las 12:00, mañana. Los plazos y condiciones anteriores no modifican las nuevas tarifas.','warn'),form([field('Comunas cubiertas (una por línea)','communes',(d.communes||[]).join('\n'),'textarea',{required:true}),grid(field('Plazo mínimo, días corridos','min_days',d.min_days,'number',{min:0,max:90,required:true}),field('Plazo máximo, días corridos','max_days',d.max_days,'number',{min:0,max:90,required:true})),field('Condiciones de referencia para pedidos anteriores','delivery_terms',d.delivery_terms,'textarea',{maxLength:1000}),field('Habilitar compras: confirmo condiciones aprobadas','enabled',d.enabled,'checkbox')],'Guardar configuración',v=>write('settings',{...v,communes:v.communes.split('\n').map(s=>s.trim()).filter(Boolean)})));root.append(c);}
 // Las fichas públicas se gestionan aparte de los costos y filtros internos.
 function applicationsEditor(o){
   const panel=details('Compatibilidad por vehículo'),list=E('div'),status=E('p','','muted');
   let busy=false,loaded=false;
   const year={min:1950,max:2100,step:1,required:true},txt={required:true,maxLength:60};
   const err=error=>new Error(error?.code==='23505'?'Ya existe una ficha activa para esta combinación. Desactívala antes de reemplazarla.':'No se pudo guardar la ficha. Revisa tus permisos y los datos ingresados.');
   async function reload(){
     if(busy)return;
     busy=true;status.textContent='Leyendo fichas…';list.replaceChildren();
     try{
       const {data,error}=await db.from('sm_vehicle_applications').select('*').eq('product_id',o.id).order('created_at',{ascending:false});
       if(error||!data)throw Error();
       const current=data.filter(r=>r.enabled&&r.product_name===o.name).length;
       status.textContent=current===1?'1 ficha activa':current+' fichas activas';
       if(!data.length)status.textContent='Este producto aún no tiene fichas.';
       for(const r of data){
         const same=r.product_name===o.name;
         const line=E('div'),match=r.verdict==='fits'?'Compatible':'No compatible';
         const label=[r.brand,r.model,r.year_from===r.year_to?r.year_from:r.year_from+'–'+r.year_to,r.engine==='*'?'Todos los motores':r.engine,r.version==='*'?'Todas las versiones':r.version].join(' · ');
         line.append(E('strong',label),E('p',[match,r.reference?'Ref. '+r.reference:'',r.source].filter(Boolean).join(' · ')),E('p',!same?'El producto cambió de nombre. Revisa la referencia y carga una nueva ficha.':r.enabled?'Activa':'Inactiva',r.enabled&&same?'good':'muted'));
         if(same||r.enabled)line.append(button(r.enabled?'Desactivar ficha':'Reactivar ficha',async()=>{
           const result=await db.from('sm_vehicle_applications').update({enabled:!r.enabled}).eq('id',r.id).eq('enabled',r.enabled).select('id');
           if(result.error)throw err(result.error);
           if(result.data?.length!==1){await reload();throw Error('Los datos cambiaron. Revisa la ficha actualizada.')}
           await reload();msg(r.enabled?'Ficha desactivada.':'Ficha reactivada.');
         }));
         list.append(line,E('hr'));
       }
       loaded=true;
     }catch{status.textContent='No se pudieron leer las fichas. Vuelve a abrir este apartado para reintentar.';loaded=false}
     finally{busy=false}
   }
   panel.addEventListener('toggle',()=>{if(panel.open&&!loaded)reload()});
   const inputs=grid(field('Marca','brand','','text',txt),field('Modelo','model','','text',txt),
    field('Desde el año','year_from','','number',year),field('Hasta el año','year_to','','number',year),
    field('Motor','engine','','text',txt),field('Versión','version','','text',txt),
    field('Resultado','verdict','','select',{required:true,values:['','Compatible','No compatible']}),
    field('Referencia de pieza u OEM','reference','','text',{maxLength:60}));
   const source=field('Fuente técnica pública','source','','text',{required:true,maxLength:140,placeholder:'Fabricante, catálogo, edición y página'});
   const submit=E('button','Publicar ficha','primary'),editor=E('form'),note=E('p');
   note.setAttribute('role','status');submit.type='submit';
   editor.append(E('h3','Nueva ficha'),E('p','Copia los datos exactos del proveedor. Escribe * en motor o versión solo si la fuente abarca todos los motores o versiones. Si faltan datos, deja la ficha pendiente.'),
     inputs,source,E('p','La fuente y la referencia son visibles en la tienda. No ingreses patentes ni datos personales.','muted'),
     field('Verifiqué estos datos con la fuente técnica','verified',false,'checkbox',{required:true}),submit,note);
   editor.addEventListener('submit',async e=>{
     e.preventDefault();if(!editor.reportValidity()||submit.disabled)return;
     submit.disabled=true;note.className='error';note.textContent='';
     try{
       const v=Object.fromEntries([...new FormData(editor)].map(([k,t])=>[k,String(t).trim()]));
       if(!v.verified||!v.verdict||!v.brand||!v.model||v.brand.includes('*')||v.model.includes('*')||!v.engine||!v.version||v.source.length<4)throw Error('Completa los datos técnicos y su fuente.');
       if([v.engine,v.version].some(t=>t.includes('*')&&t!=='*'))throw Error('Usa un valor exacto o un único asterisco.');
       if(+v.year_from>+v.year_to)throw Error('El año inicial debe ser menor o igual al año final.');
       const row={product_id:o.id,product_name:o.name,brand:v.brand,model:v.model,year_from:+v.year_from,year_to:+v.year_to,
         engine:v.engine,version:v.version,verdict:v.verdict==='Compatible'?'fits':'excluded',reference:v.reference,source:v.source};
       const {error,data}=await db.from('sm_vehicle_applications').insert(row).select('id');
       if(error||data?.length!==1)throw err(error);
       editor.reset();note.className='good';note.textContent='Ficha guardada. La tienda aplicará el cambio al recargar el catálogo.';
       await reload();
     }catch(e){note.textContent=e.message||'No se pudo guardar la ficha.'}
     finally{submit.disabled=false}
   });
   panel.append(status,list,editor);return panel;
 }
 function products(d,packages){const note=card('Inventario y fichas de compatibilidad');note.append(E('p','Agrega o modifica productos desde Administración. En Compatibilidad por vehículo puedes publicar varias fichas por producto. Registra cada combinación que confirme o descarte el fabricante. Los filtros de búsqueda por sí solos no confirman compatibilidad.'));root.append(note);for(const o of d){const c=card(o.name);c.append(E('p',`${o.category||''} · ${o.id} · ${money(o.price_clp)} · ${o.active?'Visible':'Oculto'} · Stock: ${o.stock??'sin definir'}`));if(o.stock==null||o.stock<=o.low_stock)c.append(E('p','Alerta: stock bajo o sin configurar.','warn'));if(packages)c.append(packageEditor(o,packages.find(p=>p.product_id===o.id)));c.append(applicationsEditor(o),details('Costos, alertas y filtros de búsqueda',form([grid(field('Costo unitario CLP','cost_clp',o.cost_clp,'number',{min:0,step:1}),field('Umbral stock bajo','low_stock',o.low_stock,'number',{min:0,step:1,required:true}),field('Marca vehículo','brand',o.brand),field('Modelo','model',o.model),field('Año desde','year_from',o.year_from,'number',{min:1950,max:2100}),field('Año hasta','year_to',o.year_to,'number',{min:1950,max:2100}),field('Motor / versión','engine',o.engine),field('Código OEM','oem',o.oem))],'Guardar costos y filtros',v=>write('product',{...v,id:o.id}))));root.append(c);}}
 function orders(d){const c=card('Plan de reparto');c.append(E('p','Busca por comuna, nombre del repartidor o pedido. La ruta excluye pedidos de Blue Express y usa los pedidos visibles no entregados, ordenados manualmente por fecha y prioridad. Comprueba las direcciones y el orden antes de salir.'));const available=d.filter(o=>o.fulfillment_status!=='Entregado'&&!SolucarBlue.selected(o)&&o.customer?.metodo_envio!=='retiro'&&address(o));c.append(button('Abrir ruta de hasta 8 paradas',()=>{const chosen=available.slice(0,8);if(!chosen.length)throw Error('No hay direcciones de entrega completas en esta página.');const u=new URL('https://www.google.com/maps/dir/');u.searchParams.set('api','1');u.searchParams.set('destination',address(chosen.at(-1)));if(chosen.length>1)u.searchParams.set('waypoints',chosen.slice(0,-1).map(address).join('|'));u.searchParams.set('travelmode','driving');window.open(u.href,'_blank','noopener,noreferrer');}));root.append(c);
 for(const o of d){const c=card(o.buy_order);const buyer=o.customer||{},pickup=buyer.metodo_envio==='retiro';c.append(E('strong',SolucarBlue.method(o)),E('p',`${o.fulfillment_status} · ${money(o.amount_clp)} · ${date(o.created_at)}`,'good'),E('p',`${buyer.nombre||''} · ${buyer.telefono||''} · ${buyer.correo||''}`),E('p',pickup?buyer.delivery_terms:address(o)||'Dirección de pedido antiguo: confirmar manualmente.','muted'),E('p',(o.items||[]).map(i=>`${i.cantidad} × ${i.nombre}`).join(' · ')),E('p',`Repartidor: ${o.driver||'Sin asignar'} · Fecha: ${o.delivery_date||'Pendiente'} · Prioridad: ${o.route_rank??100}`));if(o.inventory_status==='review')c.append(E('p','Revisar inventario antes de preparar.','warn'));if(o.discount_clp)c.append(E('p',`Cupón ${o.coupon_code||''}: −${money(o.discount_clp)}`));const actions=pickup?row():row(button('Imprimir etiqueta interna',()=>printLabel(o)));if(address(o))actions.append(external('Abrir dirección en Maps','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address(o))));c.append(actions);
 if(o.fulfillment_status==='Entregado')SolucarBlue.show(c,o.tracking);
 if(o.fulfillment_status!=='Entregado'){
 const reference=field(SolucarBlue.selected(o)?'Orden de Servicio (OS)':'Referencia de seguimiento','tracking',o.tracking);
 const blue=SolucarBlue.editor(reference.querySelector('input'),o);reference.hidden=pickup;
 c.append(details(pickup?'Actualizar retiro en tienda':SolucarBlue.selected(o)?'Gestionar envío individual de Blue Express':'Organizar despacho y actualizar estado',form([blue.container,grid(field('Estado','stage',o.fulfillment_status,'select',{values:stages.filter(s=>s!=='Entregado'&&(!pickup||!['Despachado','Entrega no concretada'].includes(s)))}),...(pickup?[]:[field('Repartidor responsable','driver',o.driver),field('Fecha programada','delivery_date',o.delivery_date,'date'),field('Orden de ruta (menor primero)','route_rank',o.route_rank??100,'number',{min:0,step:1})]),reference)],'Guardar y actualizar enlace',v=>{
   const tracking=blue.value(v.stage);
   if(tracking===null)throw Error('Revisa la Orden de Servicio de Blue Express.');
   return write('dispatch',{...v,tracking,id:o.id});
 })),details(pickup?'Confirmar retiro':'Confirmar recepción',form([field('Nombre de quien recibió','recipient','','text',{required:true,maxLength:100}),field('Observaciones','proof_note','','textarea',{maxLength:1000}),field('Foto opcional (solo con autorización; máximo 5 MB)','proof','', 'file',{accept:'image/jpeg,image/png,image/webp'})],'Confirmar entrega',async v=>{let path='';const file=v.proof;if(file?.size){if(file.size>5242880||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Foto no válida.');path=o.id+'/'+crypto.randomUUID()+'.'+({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type]);const {error}=await db.storage.from('sm-delivery-proof').upload(path,file,{contentType:file.type,upsert:false});if(error)throw Error(error.message);}await write('delivery',{id:o.id,recipient:v.recipient,proof_note:v.proof_note,proof_path:path});})));}else{c.append(E('p',`Recibió: ${o.recipient||'No registrado (pedido anterior)'} · ${date(o.delivered_at)}`));if(o.proof_note)c.append(E('p',o.proof_note));if(o.proof_path)c.append(button('Ver comprobante privado',async()=>{const {data,error}=await db.storage.from('sm-delivery-proof').createSignedUrl(o.proof_path,60);if(error)throw Error(error.message);const a=external('Abrir imagen (válida 60 segundos)',data.signedUrl);c.append(a);}));}
 c.append(details('Boleta / factura / nota de crédito emitida',E('p','Registra un documento ya emitido fuera de la web. No emite documentos tributarios.'),form([grid(field('Tipo de documento','document_type',o.document_type||'Boleta','select',{values:['Boleta','Factura','Nota de crédito']}),field('Folio','document_folio',o.document_folio,'text',{required:true}),field('Fecha','document_date',o.document_date,'date',{required:true}))],'Registrar documento',v=>write('document',{...v,id:o.id}))),details('Abrir incidencia de postventa',form([field('Motivo','kind','Consulta','select',{values:['Cambio','Devolución','Garantía','Consulta']}),field('Detalle','note','','textarea',{required:true,maxLength:1200})],'Registrar solicitud',v=>write('case_create',{...v,id:o.id}))));root.append(c);}}
 function coupons(d){const cf=o=>form([grid(field('Código (3–30 caracteres)','code',o.code,'text',{required:true,maxLength:30}),field('Descuento porcentual','percent',o.percent||10,'number',{min:1,max:90,required:true}),field('Compra mínima CLP','min_clp',o.min_clp||0,'number',{min:0,required:true}),field('Válido hasta (opcional)','expires_at',o.expires_at,'date')),field('Cupón activo','active',o.active,'checkbox')],'Guardar cupón',v=>write('coupon',v));const c=card('Crear cupón');c.append(E('p','Descuento sobre los productos, validado en el servidor. Sin cupos de uso; desactívalo cuando termine la campaña.'),cf({}));root.append(c);for(const o of d){const c=card(o.code+' · '+o.percent+'%');c.append(E('p',o.active?'Activo':'Inactivo'),details('Editar',cf(o)));root.append(c);}}
 function cases(d){for(const o of d){const c=card(`${o.buy_order} · ${o.kind}`);c.append(E('p',o.note),E('p','Estado: '+o.state+' · '+date(o.created_at)),form([field('Estado','state',o.state,'select',{values:['Abierto','En revisión','Resuelto','Rechazado']}),field('Resolución','resolution',o.resolution,'textarea',{maxLength:1200})],'Guardar resolución',v=>write('case_update',{...v,id:o.id})));root.append(c);}}
 function customers(d){for(const o of d){const c=card(o.name||'Comprador');c.append(E('p',o.email),E('p',`${o.orders} pedidos confirmados · ${money(o.total)} · Última compra: ${date(o.last_order)}`),button('Ver sus pedidos',()=>{module='orders';offset=0;$('#query').value=o.email;return load();}));root.append(c);}}
 function audit(d){for(const o of d){const c=card(`${o.action} · ${o.ref}`);c.append(E('p',`${date(o.at)} · ${o.actor_email||'Usuario no disponible'} · ${o.entity}`),E('small',o.detail?.nuevo?`${o.detail.anterior} → ${o.detail.nuevo}`:''));root.append(c);}}
 const renders={summary,settings,products,orders,coupons,cases,customers,audit};
 async function load(){const id=++serial;for(const b of $('#nav').children)b.setAttribute('aria-selected',String(b.dataset.module===module));root.replaceChildren(E('p','Cargando…'));$('#pagination').hidden=true;$('#query').hidden=['summary','settings','coupons'].includes(module);try{const d=await rpc('sm_ops_read',{p_module:module,p_search:$('#query').value,p_offset:offset});if(id!==serial)return;let extra;
 if(module==='settings'||module==='products'){
  const result=module==='settings'?await db.from('sm_delivery_config').select('*').eq('id',true).single():d.length?await db.from('sm_blue_packages').select('*').in('product_id',d.map(p=>p.id)):{data:[]};
  if(id!==serial)return;
  if(result.error)msg('No se pudieron leer los ajustes de entrega.',true);
  else extra=result.data;
 }
 root.replaceChildren();renders[module](d,extra);rows=Array.isArray(d)?d:[];if(Array.isArray(d)&&!d.length&&!['products','orders','coupons'].includes(module))root.append(E('p','No hay registros.'));if(Array.isArray(d)&&!d.length&&['products','orders'].includes(module))root.append(E('p','No hay registros para esta búsqueda.'));$('#pagination').hidden=!Array.isArray(d)||module==='coupons';$('#prev').disabled=offset===0;$('#next').disabled=rows.length<50;$('#page').textContent='Página '+(offset/50+1);}catch(e){if(id!==serial)return;root.replaceChildren(E('p',e.message,'error'));}}
 try{const {data:{user},error}=await db.auth.getUser();if(error||!user||await rpc('is_store_admin')!==true)throw Error('Inicia sesión como administrador desde Administración.');$('#dashboard').hidden=false;msg('Sesión administrativa verificada.');for(const [key,name] of Object.entries(mods)){const b=button(name,()=>{module=key;offset=0;$('#query').value='';return load();});b.dataset.module=key;$('#nav').append(b);}$('#refresh').onclick=load;$('#query').addEventListener('change',()=>{offset=0;load();});$('#query').addEventListener('keydown',e=>{if(e.key==='Enter'){offset=0;load();}});$('#prev').onclick=()=>{offset=Math.max(0,offset-50);load();};$('#next').onclick=()=>{offset+=50;load();};await load();}catch(e){msg(e.message,true);}
})();
