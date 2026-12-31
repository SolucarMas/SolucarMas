/* Panel SOLUCAR MÁS: permisos reales concedidos por RLS en Supabase, nunca por el correo del navegador. */
'use strict';
(async () => {
  const $=s=>document.querySelector(s), conf=window.SOLUCAR_AUTH_CONFIG||{};
  const login=$('#loginBox'),dashboard=$('#dashboard');
  const status=(sel,msg,error=false)=>{const node=$(sel);if(!node)return;node.textContent=msg;node.className='status '+(error?'error':msg?'good':'')};
  if(!window.supabase?.createClient||!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(conf.url||'')||!conf.publishableKey){
    status('#loginStatus','No se encontró la configuración pública de Supabase. Comprueba supabase-config.js.',true);return;
  }
  const db=window.supabase.createClient(conf.url,conf.publishableKey,{auth:{autoRefreshToken:true,persistSession:true}});
  let products=[],editing=null,originalImage=null,sales=[],salesGeneration=0,editorToken=0;
  let adminPage=0,adminTotal=0,adminGeneration=0,adminDebounce;
  const publicPhoto=(path,id)=>path ? conf.url.replace(/\/$/,'')+'/storage/v1/object/public/store-products/'+path.split('/').map(encodeURIComponent).join('/') : window.SMIconos?.fotoLocal?.(id)||'';
  function showCurrentPhoto(){
    const preview=$('#productPreview'),src=publicPhoto(originalImage,editing);
    if(src)preview.src=src;else preview.removeAttribute('src');
    preview.classList.toggle('hidden',!src);
  }
  const money=n=>new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(n);
  // El campo de precio es texto para mostrar separadores de miles, pero se guarda un entero.
  const formatPrice=value=>{
    const digits=String(value??'').replace(/\D/g,'').replace(/^0+(?=\d)/,'');
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g,'.');
  };
  const parsePrice=value=>{
    const digits=String(value??'').replace(/\D/g,'');
    return digits ? Number(digits) : NaN;
  };
  function keepPriceFormatted(){
    const input=$('#productPrice');
    const current=input.value;
    const beforeCursor=current.slice(0,input.selectionStart??current.length).replace(/\D/g,'').length;
    const formatted=formatPrice(current);
    if(current===formatted)return;
    input.value=formatted;
    if(document.activeElement===input){
      let index=0,seen=0;
      while(index<formatted.length&&seen<beforeCursor){
        if(/\d/.test(formatted[index]))seen++;
        index++;
      }
      input.setSelectionRange(index,index);
    }
  }
  // Permite categorías habituales, categorías ya existentes y una nueva opción personalizada.
  function refreshCategoryOptions(){
    const group=$('#existingCategoriesGroup');
    const select=$('#productCategory');
    const selected=select.value;
    group.replaceChildren();
    const known=new Set(Array.from(select.options).filter(opt=>opt.parentElement!==group).map(opt=>opt.value));
    const extras=[...new Set(products.map(p=>p.category?.trim()).filter(Boolean))]
      .filter(category=>!known.has(category))
      .sort((a,b)=>a.localeCompare(b,'es-CL'));
    for(const category of extras){
      const opt=document.createElement('option');opt.value=category;opt.textContent=category;group.append(opt);
    }
    group.disabled=extras.length===0;
    if(Array.from(select.options).some(opt=>opt.value===selected))select.value=selected;
  }
  function syncCustomCategory(){
    const custom=$('#productCategory').value==='__new__';
    $('#customCategoryRow').classList.toggle('hidden',!custom);
    $('#productCategoryCustom').required=custom;
    if(!custom)$('#productCategoryCustom').value='';
  }
  function selectedCategory(){
    return ($('#productCategory').value==='__new__' ? $('#productCategoryCustom').value : $('#productCategory').value).trim();
  }
  const cleanId=name=>name.toLocaleLowerCase('es-CL').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,36);
  const imageTypes=new Set(['image/jpeg','image/png','image/webp']);
  async function checkAccess(){
    const {data:{user},error}=await db.auth.getUser();
    if(error||!user){login.classList.remove('hidden');dashboard.classList.add('hidden');return}
    const {data:allowed,error:permissionError}=await db.rpc('is_store_admin');
    if(permissionError||allowed!==true){login.classList.remove('hidden');dashboard.classList.add('hidden');
      status('#loginStatus','Esta cuenta inició sesión, pero no tiene permisos de administración. Debe autorizarse su usuario en la tabla store_admins de Supabase.',true);return}
    login.classList.add('hidden');dashboard.classList.remove('hidden');$('#loggedUser').textContent=user.email||'Administrador';
    window.SMAdminMR?.init(db);
    await Promise.all([loadProducts(),loadSales()]);
  }
  async function loadProducts(){
    const generation=++adminGeneration;
    status('#listStatus','Cargando catálogo…');$('#adminPrev').disabled=$('#adminNext').disabled=true;
    const {data,error}=await db.rpc('sm_catalog_page_v1',{p_query:$('#adminSearch').value.trim(),p_offset:adminPage*48,p_admin:true,p_only_active:$('#adminActiveOnly').checked});
    if(generation!==adminGeneration)return;
    if(error||!Array.isArray(data?.items)||!Number.isSafeInteger(data.total)){status('#listStatus','No se pudo cargar el catálogo: '+(error?.message||'respuesta inválida'),true);return;}
    adminTotal=data.total;if(adminPage>0&&adminPage*48>=adminTotal){adminPage=Math.max(0,Math.ceil(adminTotal/48)-1);return loadProducts();}
    products=data.items;refreshCategoryOptions();draw();status('#listStatus','');
  }
  function draw(){
    const root=$('#productList');root.replaceChildren();
    $('#productCount').textContent=`${adminTotal.toLocaleString('es-CL')} productos encontrados`;
    $('#adminPage').textContent=`Página ${adminPage+1} de ${Math.max(1,Math.ceil(adminTotal/48))}`;
    $('#adminPrev').disabled=adminPage===0;$('#adminNext').disabled=(adminPage+1)*48>=adminTotal;
    const visible=products;
    if(!visible.length){const msg=document.createElement('p');msg.textContent='No hay productos que coincidan con los filtros.';root.append(msg);}
    for(const p of visible){
      const item=document.createElement('article');item.className='item';
      const image=document.createElement('img');image.alt='Imagen de '+p.name;
      image.src=publicPhoto(p.image_path,p.id)||'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 150"><rect width="180" height="150" fill="#e9edf2"/><text x="90" y="78" text-anchor="middle" font-family="Arial" font-size="14" fill="#55677b">Foto actual / referencia</text></svg>');
      const details=document.createElement('div');
      const title=document.createElement('div');title.className='item-title';title.textContent=p.name;
      const meta=document.createElement('p');meta.className='item-meta';meta.textContent=`${p.category} · ${money(p.price_clp)} · ${p.active?'Visible':'Oculto'} · Stock: ${p.stock==null?'Sin configurar':p.stock}`;
      details.append(title,meta);
      const edit=document.createElement('button');edit.type='button';edit.textContent='Editar';edit.className='secondary';edit.addEventListener('click',()=>openEditor(p));
      const actions=document.createElement('div');actions.className='item-actions';
      actions.append(edit);
      const inventory=document.createElement('button');inventory.type='button';inventory.className='secondary';inventory.textContent='Stock';inventory.addEventListener('click',()=>editStock(p,inventory));actions.append(inventory);
      const toggle=document.createElement('button');toggle.type='button';toggle.className='secondary';toggle.textContent=p.active?'Ocultar':'Publicar';
      toggle.setAttribute('aria-label',(p.active?'Ocultar':'Publicar')+' producto '+p.name);
      toggle.addEventListener('click',()=>toggleVisibility(p,toggle));actions.append(toggle);
      const remove=document.createElement('button');remove.type='button';remove.className='danger';remove.textContent='Eliminar';
      remove.setAttribute('aria-label','Eliminar producto '+p.name);
      remove.addEventListener('click',()=>deleteProduct(p,remove));
      actions.append(remove);
      item.append(image,details,actions);root.append(item);
    }
  }
  async function editStock(product,button){
    const entered=prompt('Stock disponible de '+product.name+' (vacío = control manual):',product.stock??'');
    if(entered===null)return;
    const raw=entered.trim(),value=raw===''?null:Number(raw);
    if(value!==null&&(!/^\d+$/.test(raw)||!Number.isSafeInteger(value)||value>2147483647))return status('#listStatus','Stock inválido.',true);
    button.disabled=true;
    try{let q=db.from('store_products').update({stock:value}).eq('id',product.id);q=product.stock==null?q.is('stock',null):q.eq('stock',product.stock);const {data,error}=await q.select('id');if(error||!data?.length)throw Error(error?.message||'El stock cambió mientras editabas. Vuelve a revisar.');await loadProducts();status('#listStatus','Stock actualizado.');}catch(e){await loadProducts();status('#listStatus',e.message,true);}finally{button.disabled=false;}
  }
  const orderStates=['Pago recibido','En preparación','Listo para despacho','Despachado','Entregado','Entrega no concretada'];
  const paymentLabels={creating:'Creando',pending:'Pendiente',processing:'Procesando',authorized:'Pagado',rejected:'Rechazado',aborted:'Cancelado',failed:'Fallido',review:'Por conciliar'};
  const mailLabels={pending:'Pendiente',sending:'En proceso',sent:'Aceptado por Resend',failed:'Error de envío'};
  function el(tag,value,cls){const node=document.createElement(tag);if(value!=null)node.textContent=value;if(cls)node.className=cls;return node;}
  async function loadSales(){
    const generation=++salesGeneration;status('#salesStatus','Cargando pedidos…');
    const {data,error}=await db.rpc('list_webpay_sales');if(generation!==salesGeneration)return;
    if(error){sales=[];drawSales();return status('#salesStatus','No se pudieron cargar los pedidos. Comprueba la migración SQL y los permisos.',true);}
    sales=Array.isArray(data)?data:[];drawSales();status('#salesStatus',`${sales.length} pedidos recientes`);
  }
  function drawSales(){
    const root=$('#salesList');root.replaceChildren();const filter=$('#salesFilter').value;
    const visible=sales.filter(o=>{
      if(filter==='blue'||filter==='blue_pending'){
        if(!o.finalized_at||o.environment!=='production'||o.status!=='authorized'||!SolucarBlue.selected(o))return false;
        return filter==='blue'||(o.fulfillment_status!=='Entregado'&&!SolucarBlue.parse(o.tracking));
      }
      return filter==='all'||o.status===filter||o.environment===filter||(filter==='review'&&o.status==='processing');
    });
    if(!visible.length)root.append(el('p','No hay pedidos para este filtro.'));
    for(const o of visible){
      const card=el('article',null,'sale-row');card.append(el('h3',o.buy_order+' · '+money(o.amount_clp)),el('p',`${paymentLabels[o.status]||o.status} · ${o.environment==='production'?'REAL':'PRUEBA'} · ${new Date(o.created_at).toLocaleString('es-CL')}`));
      if(o.status==='authorized'&&o.environment==='production')card.append(el('p',o.finalized_at?'Entrega: '+o.fulfillment_status:'Venta anterior a la actualización: revisar manualmente.'));
      if(o.inventory_status==='review')card.append(el('p','Revisar inventario: '+(o.inventory_notes||[]).map(i=>`${i.nombre} (pedido ${i.cantidad}, disponible ${i.disponible??'sin registro'})`).join(' · '),'sale-alert'));
      const info=el('details');info.append(el('summary','Ver productos y datos del comprador'));const c=o.customer||{};
      for(const item of o.items||[])info.append(el('p',`${item.nombre} × ${item.cantidad} — ${money(item.subtotal)}`));
      for(const [label,val] of [['Nombre',c.nombre],['Correo',c.correo],['Teléfono',c.telefono],['Comuna',c.comuna],['Dirección',[c.calle,c.numero,c.unidad,c.comuna,c.region].filter(Boolean).join(', ')],['Receptor',c.receptor],['Indicaciones',c.notas],['Autorización',o.authorization_code]])if(val)info.append(el('p',label+': '+val));
      card.append(el("strong",SolucarBlue.method(o)),info);if(c.metodo_envio==="retiro")info.append(el("p",c.delivery_terms));
      const buttons=el('div',null,'sale-buttons');
      if(o.finalized_at&&o.environment==='production'&&o.status==='authorized'){
        card.append(el('p',`Correo cliente: ${mailLabels[o.mail?.customer]||'Sin registro'} · Tienda: ${mailLabels[o.mail?.store]||'Sin registro'}`));
        const controls=el('div',null,'sale-controls'),state=el('select'),tracking=el('input');state.setAttribute('aria-label','Estado de entrega');tracking.setAttribute('aria-label','Número o información de seguimiento');tracking.placeholder='Seguimiento (opcional)';tracking.maxLength=200;tracking.value=o.tracking||'';
        for(const value of orderStates){if(c.metodo_envio==='retiro'&&['Despachado','Entrega no concretada'].includes(value))continue;const opt=el('option',c.metodo_envio==='retiro'&&value==='Listo para despacho'?'Listo para retiro':value);opt.value=value;state.append(opt);}state.value=o.fulfillment_status;
        const save=el('button','Guardar estado');save.type='button';const blue=SolucarBlue.editor(tracking,o);
        save.addEventListener('click',()=>{
          const ref=blue.value(state.value);
          if(ref!==null)updateFulfillment(o,save,state.value,ref);
        });
        controls.append(state,tracking,save);card.append(blue.container,controls);
        if(o.mail?.customer!=='sent'||o.mail?.store!=='sent'){const retry=el('button','Reintentar correos','secondary');retry.type='button';retry.addEventListener('click',()=>retrySale(o,retry));buttons.append(retry);}
      }
      if(['review','processing'].includes(o.status)){const retry=el('button','Consultar con Transbank','secondary');retry.type='button';retry.addEventListener('click',()=>retrySale(o,retry));buttons.append(retry);}
      if(buttons.childNodes.length)card.append(buttons);root.append(card);
    }
  }
  async function updateFulfillment(order,button,newState,tracking,retry=false){
    button.disabled=true;status('#salesStatus','Guardando estado…');
    try{
      const {data}=await db.auth.getSession();if(!data.session)throw Error('Sesión vencida');
      const payload=retry?{id:order.id,retry:true}:{id:order.id,status:newState,tracking};
      const r=await fetch(conf.url.replace(/\/$/,'')+'/functions/v1/webpay?accion=seguimiento-admin',{method:'POST',headers:{apikey:conf.publishableKey,Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const result=await r.json().catch(()=>({}));if(!r.ok||!result.ok)throw Error(result.error||'No se confirmó la operación.');
      await loadSales();
      status('#salesStatus',result.changed?'Estado guardado. El enlace del cliente ya muestra el nuevo estado.':'El estado no cambió.');
    }catch(e){await loadSales();status('#salesStatus',e.message+' Revisa el pedido antes de repetir.',true);}finally{button.disabled=false;}
  }
  async function retrySale(order,button){
    button.disabled=true;status('#salesStatus','Consultando servidor…');
    try{const {data}=await db.auth.getSession();if(!data.session)throw Error('Sesión vencida');const res=await fetch(conf.url.replace(/\/$/,'')+'/functions/v1/webpay?accion=postventa-admin&pedido='+encodeURIComponent(order.id),{method:'POST',headers:{apikey:conf.publishableKey,Authorization:'Bearer '+data.session.access_token}});if(!res.ok)throw Error('No se pudo consultar la operación.');await loadSales();}catch(e){status('#salesStatus',e.message,true);}finally{button.disabled=false;}
  }
  // Cambiar visibilidad sin borrar el registro ni las fotos; RLS exige administración autorizada.
  async function toggleVisibility(product,button){
    button.disabled=true;
    const next=!product.active;
    status('#listStatus',(next?'Publicando':'Ocultando')+' «'+product.name+'»…');
    try{
      const {data,error}=await db.from('store_products').update({active:next,updated_at:new Date().toISOString()})
        .eq('id',product.id).select('id,active');
      if(error)throw error;
      if(!data?.length)throw Error('No se modificó el producto. Revisa la política RLS.');
      await loadProducts();
      status('#listStatus','«'+product.name+'» '+(next?'aparece':'ya no aparece')+' en la tienda.');
    }catch(err){status('#listStatus','Error: '+(err.message||'No se pudo actualizar.'),true)}
    finally{button.disabled=false}
  }
  // Borrado real del catálogo, con autorización RLS. Los pedidos anteriores
  // conservan una instantánea de los productos comprados (webpay_orders.items).
  async function deleteProduct(product,button){
    const name=product.name;
    if(!confirm(`¿Eliminar definitivamente «${name}» de la tienda?\n\nDejará de aparecer en el catálogo y no podrá comprarse. Esta acción no se puede deshacer.`))return;
    button.disabled=true;
    status('#listStatus','Eliminando «'+name+'»…');
    try{
      const {data,error}=await db.from('store_products').delete().eq('id',product.id).select('id');
      if(error)throw error;
      if(!data?.length)throw Error('No se pudo eliminar. Verifica que la cuenta tenga permiso de eliminación en Supabase.');
      if(editing===product.id){editing=null;originalImage=null;$('#productEditor').classList.add('hidden');}
      await loadProducts();
      status('#listStatus','«'+name+'» fue eliminado del catálogo. Las compras anteriores permanecen registradas.');
    }catch(err){status('#listStatus','No se pudo eliminar: '+(err.message||'Error desconocido'),true);}
    finally{button.disabled=false;}
  }
  function openEditor(product=null){
    editorToken++;editing=product?.id||null;originalImage=product?.image_path||null;
    $('#editorTitle').textContent=product?'Editar producto':'Nuevo producto';
    $('#productId').value=product?.id||'';$('#productName').value=product?.name||'';
    const category=product?.category||'';
    const select=$('#productCategory');
    if(category&&!Array.from(select.options).some(opt=>opt.value===category)){
      const option=document.createElement('option');option.value=category;option.textContent=category;
      $('#existingCategoriesGroup').append(option);$('#existingCategoriesGroup').disabled=false;
    }
    select.value=category;
    $('#productCategoryCustom').value='';syncCustomCategory();
    $('#productPrice').value=product?.price_clp==null ? '' : formatPrice(product.price_clp);
    $('#productDetails').value=product?.details||'';$('#productSort').value=product?.sort_order??(products.length+1)*10;
    $('#productActive').checked=product?.active??true;$('#productPhoto').value='';
    showCurrentPhoto();
    status('#editStatus','');$('#productEditor').classList.remove('hidden');$('#productEditor').scrollIntoView({behavior:'smooth',block:'start'});
  }
  async function save(event){
    event.preventDefault();
    /* Todo se fija AL INICIO: producto, operación (crear/editar), datos del formulario y foto.
       Abrir otro producto durante la subida ya no puede mezclar campos ni cambiar el destino. */
    const token=editorToken, op=editing?'update':'insert', baseImage=originalImage;
    const name=$('#productName').value.trim(), category=selectedCategory();
    const price=parsePrice($('#productPrice').value), sort=Number($('#productSort').value);
    const details=$('#productDetails').value.trim(), active=$('#productActive').checked;
    if(name.length<3||category.length<2||category.length>60||!Number.isInteger(price)||price<1||price>5000000||!Number.isInteger(sort)){
      status('#editStatus','Revisa nombre, categoría, precio y orden.',true);return}
    const id=editing||(`${cleanId(name)||'producto'}-${crypto.randomUUID().slice(0,6)}`);
    if(id.length>50||!/^[a-z0-9-]{3,50}$/.test(id))return status('#editStatus','El identificador generado no es válido.',true);
    const file=$('#productPhoto').files[0];
    if(file&&(!imageTypes.has(file.type)||file.size>5*1024*1024))return status('#editStatus','Solo imágenes JPG, PNG o WebP de hasta 5 MB.',true);
    const button=$('#saveBtn');button.disabled=true;status('#editStatus','Guardando «'+name+'»…');
    // Si el usuario abrió otro producto mientras tanto, el resultado se informa en la lista (no en el editor ajeno).
    const report=(msg,isError=false)=>token===editorToken?status('#editStatus',msg,isError):status('#listStatus',msg,isError);
    let uploadedKey=null;
    try{
      let path=baseImage;
      if(file){
        const suffix=file.type==='image/jpeg'?'jpg':file.type==='image/png'?'png':'webp';
        const objectKey=`${id}/${crypto.randomUUID()}.${suffix}`;
        const {error:uploadError}=await db.storage.from('store-products').upload(objectKey,file,{contentType:file.type,upsert:false,cacheControl:'3600'});
        if(uploadError)throw Error('No se pudo subir la fotografía: '+uploadError.message);
        path=objectKey;uploadedKey=objectKey;
      }
      const row={id,name,category,details,price_clp:price,image_path:path,active,sort_order:sort,updated_at:new Date().toISOString()};
      // .select('id') devuelve las filas realmente escritas: 0 filas = nada se guardó (RLS, producto eliminado, etc.).
      const {data,error}=op==='update'?await db.from('store_products').update(row).eq('id',id).select('id'):await db.from('store_products').insert(row).select('id');
      if(error)throw Error(error.message);
      if(!Array.isArray(data)||data.length!==1||data[0].id!==id)throw Object.assign(Error('No se guardó ningún cambio en «'+name+'» (0 filas modificadas). El producto pudo haber sido eliminado o la cuenta no tiene permiso de edición.'),{zeroRows:true});
      uploadedKey=null;
      if(token===editorToken){editing=id;originalImage=path;$('#productId').value=id;$('#productPhoto').value='';}
      await loadProducts(); // primero recargar (limpia #listStatus) y luego informar
      report('«'+name+'» '+(op==='insert'?'creado':'guardado')+(file?' con su nueva fotografía':'')+'. El catálogo público se actualizará cuando los clientes recarguen la tienda.');
    }catch(err){
      // Foto subida pero fila no escrita: se elimina SOLO ese archivo recién subido para no dejar huérfanos.
      if(uploadedKey){try{await db.storage.from('store-products').remove([uploadedKey])}catch{}}
      report(err.message||'No se pudo guardar el producto.',true);
    }
    finally{button.disabled=false}
  }
  $('#loginForm').addEventListener('submit',async e=>{
    e.preventDefault();const button=e.target.querySelector('button');button.disabled=true;
    status('#loginStatus','Comprobando credenciales…');
    const {error}=await db.auth.signInWithPassword({email:$('#adminEmail').value.trim(),password:$('#adminPassword').value});
    button.disabled=false;
    if(error)return status('#loginStatus','No se pudo iniciar sesión: '+error.message,true);
    $('#adminPassword').value='';await checkAccess();
  });
  let simulationId = null, simulationEvent = null;
  function newSimulation(){
    simulationId=crypto.randomUUID();simulationEvent=null;$('#simulationTracking').value='';
    $('#simulationOrder').textContent='Pedido PRUEBA-'+simulationId.slice(0,8).toUpperCase();
    $('#simulationStage').selectedIndex=0;
    $('#simulationConsent').checked=false;
    for(const sel of ['#simulationStatus','#simulationStatusCustomer','#simulationStatusStore','#simulationStatusFulfillment'])status(sel,'');
  }
  newSimulation();
  $('#simulateSale').addEventListener('click',newSimulation);
  $('#simulationEmail').addEventListener('input',newSimulation);
  async function sendSimulation(kind){
    const input=$('#simulationEmail');
    if(!input.value.trim()||!input.checkValidity()){input.reportValidity();return status('#simulationStatus','Ingresa un correo válido para el cliente de prueba.',true);}
    if(!simulationId)newSimulation();
    const consent=$('#simulationConsent');
    if(kind!=='tienda'&&!consent.checked){consent.focus();return status('#simulationStatus','Confirma que tienes permiso para enviar el correo de prueba.',true);}
    const controls=['#simulationMailCustomer','#simulationMailStore','#simulationMailBoth','#simulateSale','#simulationEmail','#simulationConsent','#simulationStage','#simulationTracking','#simulationMailStatus'].map($);
    controls.forEach(el=>el.disabled=true);
    const requested=kind==='ambos'?['cliente','tienda']:[kind];
    const selector=k=>k==='estado'?'#simulationStatusFulfillment':k==='cliente'?'#simulationStatusCustomer':'#simulationStatusStore';
    requested.forEach(k=>status(selector(k),kind==='estado'?'Guardando seguimiento…':'Solicitando envío a Resend…'));
    status('#simulationStatus','');
    try {
      const {data}=await db.auth.getSession();if(!data.session)throw Error('Sesión vencida. Inicia sesión nuevamente.');
      if(kind==='estado'){
        const stage=$('#simulationStage').value,tracking=$('#simulationTracking').value;
        const key=JSON.stringify([stage,tracking,input.value.trim()]);
        if(!simulationEvent||simulationEvent.key!==key)simulationEvent={key,eventId:crypto.randomUUID(),eventDate:new Date().toISOString()};
      }
      const r=await fetch(conf.url.replace(/\/$/,'')+'/functions/v1/webpay?accion=simular-postventa',{method:'POST',headers:{apikey:conf.publishableKey,Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({id:simulationId,kind,customerEmail:input.value.trim(),recipientConsent:consent.checked,...(kind==='estado'?{stage:$('#simulationStage').value,tracking:$('#simulationTracking').value,eventId:simulationEvent.eventId,eventDate:simulationEvent.eventDate}:{})})});
      const result=await r.json();if(!r.ok||!result.ok)throw Error(result.error||'No se pudo enviar (HTTP '+r.status+').');
      if(kind==='estado'){if(result.updated!==true)throw Error('Actualiza primero la función Webpay.');status('#simulationStatusFulfillment','Estado actualizado. Abre el enlace del mismo correo original. No se envió otro correo.');return;}
      if(!Array.isArray(result.results)||result.results.length!==requested.length||!requested.every(k=>result.results.some(x=>x.kind===k&&typeof x.to==='string')))throw Error('Actualiza primero la función webpay a la versión de postcompra. No se puede confirmar este resultado.');
      for(const x of result.results){
        status(selector(x.kind),x.accepted?'Aceptado por Resend → '+x.to+'\nID: '+x.providerId:'No se confirmó el envío a '+x.to+' ('+(x.http?'HTTP '+x.http:'sin respuesta')+'). Revisa Resend o reintenta con el mismo pedido.',!x.accepted);
      }
      status('#simulationStatus',result.results.every(x=>x.accepted)?'Solicitud aceptada. Revisa la bandeja de entrada y spam.':'Uno o más correos no se confirmaron.',result.results.some(x=>!x.accepted));
    }catch(e){requested.forEach(k=>status(selector(k),e.message,true));status('#simulationStatus','No se pudo confirmar la prueba.',true);}finally{controls.forEach(el=>el.disabled=false);}
  }
  $('#simulationMailStatus').addEventListener('click',()=>sendSimulation('estado'));
  $('#simulationMailCustomer').addEventListener('click',()=>sendSimulation('cliente'));
  $('#simulationMailStore').addEventListener('click',()=>sendSimulation('tienda'));
  $('#simulationMailBoth').addEventListener('click',()=>sendSimulation('ambos'));
  $('#refreshSales').addEventListener('click',loadSales);$('#salesFilter').addEventListener('change',drawSales);
  $('#logoutBtn').addEventListener('click',async()=>{window.SMAdminMR?.reset();++salesGeneration;++adminGeneration;clearTimeout(adminDebounce);adminPage=0;products=[];$('#productList').replaceChildren();sales=[];$('#salesList').replaceChildren();$('#simulationEmail').value='contacto@solucarmas.cl';newSimulation();await db.auth.signOut();dashboard.classList.add('hidden');login.classList.remove('hidden');status('#loginStatus','Sesión cerrada.');});
  $('#productCategory').addEventListener('change',syncCustomCategory);
  $('#productPrice').addEventListener('input',keepPriceFormatted);
  $('#adminSearch')?.addEventListener('input',()=>{clearTimeout(adminDebounce);++adminGeneration;$('#adminPrev').disabled=$('#adminNext').disabled=true;adminPage=0;adminDebounce=setTimeout(loadProducts,300);});
  $('#adminActiveOnly')?.addEventListener('change',()=>{clearTimeout(adminDebounce);adminPage=0;loadProducts();});
  $('#adminPrev').addEventListener('click',()=>{if(adminPage>0){adminPage--;loadProducts();}});
  $('#adminNext').addEventListener('click',()=>{adminPage++;loadProducts();});
  $('#newBtn').addEventListener('click',()=>openEditor());
  $('#cancelBtn').addEventListener('click',()=>$('#productEditor').classList.add('hidden'));
  $('#productForm').addEventListener('submit',save);
  $('#productPhoto').addEventListener('change',()=>{
    const file=$('#productPhoto').files[0],preview=$('#productPreview');
    if(!file){showCurrentPhoto();return}
    if(!imageTypes.has(file.type)||file.size>5*1024*1024){status('#editStatus','Archivo inválido: usa JPG, PNG o WebP hasta 5 MB.',true);$('#productPhoto').value='';return}
    preview.src=URL.createObjectURL(file);preview.classList.remove('hidden');
  });
  $('#resetPhotoBtn').addEventListener('click',()=>{$('#productPhoto').value='';showCurrentPhoto()});
  await checkAccess();
})();
