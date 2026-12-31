'use strict';
window.SMAdminMR=(()=>{
 const fields='sku;nombre;familia;marca;detalle;marca_auto;modelo;desde;hasta';
 const $=id=>document.getElementById(id), table='sm_mr_parts',families=window.SMFamiliasMR;
 const skuPattern=/^[A-Z0-9][A-Z0-9._/-]{1,47}$/;
 function parse(csv){
   const lines=csv.replace(/^\uFEFF/,'').trimEnd().split(/\r\n?|\n/);
   const sep=lines[0].includes(';')?';':',';
   function cells(line,i){
     let str='',quoted=false;const row=[];
     for(let j=0;j<line.length;j++){
       const c=line[j];
       if(c==='"'){
         if(quoted&&line[j+1]==='"'){str+='"';j++}
         else quoted=!quoted;
       }else if(!quoted&&c===sep){row.push(str.trim());str=''}
       else str+=c;
     }
     if(quoted)throw Error('Comillas sin cerrar en la fila '+i);
     return [...row,str.trim()];
   }
   if(cells(lines[0],1).join(';').toLowerCase()!==fields)throw Error('Usa las nueve columnas de la plantilla en el mismo orden.');
   const map=new Map();
   for(let i=1;i<lines.length;i++){
     if(!lines[i].trim())continue;
     const row=cells(lines[i],i+1),[code,name,family,brand,spec,make,model,y1,y2]=row;
     const fail=reason=>{throw Error('Fila '+(i+1)+' · '+reason)};
     if(row.length!==9)fail('Se esperaban nueve columnas.');
     const sku=code.toUpperCase();
     if(!skuPattern.test(sku)||/^\d{1,6}$/.test(sku))fail('Revisa el código y sus ceros iniciales.');
     if(!families.some(f=>f[0]===family))fail('Familia desconocida. Usa un identificador de la lista.');
     if(name.length<2||name.length>120||!brand||brand.length>64||spec.length>140)fail('Revisa nombre, marca o detalle.');
     if(row.some(x=>/[\u0000-\u001f\uFFFD]/.test(x)))fail('Revisa la codificación UTF-8.');
     if(!map.has(sku))map.set(sku,{sku,name,family,brand,spec,applications:[]});
     const part=map.get(sku);
     if(part.name!==name||part.brand!==brand||part.family!==family||part.spec!==spec)fail('Los datos del código '+sku+' cambian entre filas.');
     if(make||model||y1||y2){
       if(!make||make.length>60||!model||model.length>180||![y1,y2].every(y=>/^(19|20)\d{2}$/.test(y))||+y1>+y2)fail('Completa marca, modelo y rango de años del vehículo.');
       part.applications=merge(part.applications,[[make,model,+y1,+y2]]);
       if(part.applications.length>2000)fail('Se superaron las 2.000 aplicaciones del código '+sku+'.');
     }
   }
   if(!map.size)throw Error('El archivo no contiene registros.');
   return [...map.values()];
 }
 function merge(a,b){
   return [...new Map([...a,...b].map(x=>[JSON.stringify(x).toUpperCase(),x])).values()];
 }
 let db,bound=false,prepared=[],rev=0,look=0,timer;
 const msg=(t,err=false)=>{$('mrMessage').textContent=t;$('mrMessage').className=err?'status error':'status'};
 function invalidate(){++rev;prepared=[];$('mrApply').disabled=true;$('mrSample').replaceChildren();msg('')}
 function reset(){
   invalidate();clearTimeout(timer);++look;db=null;
   $('mrUpload').value='';$('mrLookup').value='';$('mrCurrent').replaceChildren();$('mrTotals').textContent='';$('mrAdmin').open=false;
 }
 async function totals(){
   if(!db)return;
   const v=await db.from(table).select('sku',{count:'exact',head:true}).eq('active',true);
   if(db)$('mrTotals').textContent=v.error?'No se pudo consultar el catálogo.':v.count.toLocaleString('es-CL')+' referencias visibles para cotizar.';
 }
 async function lookup(){
   const ticket=++look,sku=$('mrLookup').value.trim().toUpperCase(),box=$('mrCurrent');box.replaceChildren();
   if(!skuPattern.test(sku)||!db)return;
   const r=await db.from(table).select('sku,name,brand,active,applications').eq('sku',sku).maybeSingle();
   if(ticket!==look)return;
   const p=r.data;
   if(!p){box.textContent=r.error?'Error al consultar el código.':'Código sin registrar.';return}
   const text=document.createElement('p');text.textContent=[p.name,p.brand,p.applications.length+' aplicaciones',p.active?'Visible':'Oculto'].join(' · ');
   const toggle=document.createElement('button');toggle.type='button';toggle.className='secondary';toggle.textContent=p.active?'Ocultar referencia':'Publicar para cotizar';
   toggle.onclick=async()=>{
     if(!db||!confirm('¿'+toggle.textContent+' '+sku+'?'))return;
     toggle.disabled=true;
     const res=await db.from(table).update({active:!p.active}).eq('sku',sku).eq('active',p.active).select('sku').single();
     if(ticket!==look)return;
     if(res.error){box.textContent='No se pudo actualizar. Consulta el código nuevamente.';return}
     await Promise.all([totals(),lookup()]);
   };box.append(text,toggle);
 }
 async function preview(){
   invalidate();const token=rev;
   try{
     const file=$('mrUpload').files[0];if(!file)throw Error('Selecciona un archivo CSV.');
     msg('Validando filas y códigos…');const data=parse(await file.text());
     if(token!==rev)return;
     const items=[],sample=[];let existing=0;
     for(let i=0;i<data.length;i+=80){
       const group=data.slice(i,i+80);
       const res=await db.from(table).select('sku,name,family,brand,spec,applications').in('sku',group.map(p=>p.sku));
       if(token!==rev)return;
       if(res.error)throw Error('No se pudo contrastar el lote con el catálogo actual.');
       const old=new Map(res.data.map(p=>[p.sku,p]));existing+=old.size;
       for(const p of group){
         const prev=old.get(p.sku);
         if(prev){
           if(prev.brand.toUpperCase()!==p.brand.toUpperCase())throw Error('El código '+p.sku+' ya está asociado a otra marca. Revisa la fuente.');
           p.applications=merge(prev.applications,p.applications);p.spec=p.spec||prev.spec;
           if(p.applications.length>2000)throw Error('El código '+p.sku+' excede las 2.000 aplicaciones.');
         }
         if(sample.length<5)sample.push(p.sku+' · '+p.name+' · '+p.brand);
         items.push(p);
       }
     }
     prepared=items;$('mrSample').textContent='Muestra — '+sample.join(' / ');
     msg((items.length-existing)+' códigos nuevos visibles y '+existing+' actualizaciones. Se conservan aplicaciones y visibilidad anteriores. Se actualizan nombre, familia y detalle.');$('mrApply').disabled=false;
   }catch(e){if(token===rev)msg(e.message,true)}
 }
 async function apply(){
   if(!db||!prepared.length||!confirm('¿Importar '+prepared.length+' referencias para cotizar en Solucar Más?'))return;
   const token=rev,items=prepared;let done=0;
   for(const id of ['mrUpload','mrPreview','mrApply'])$(id).disabled=true;
   try{
     while(done<items.length&&token===rev){
       const group=items.slice(done,done+80);
       const r=await db.from(table).upsert(group,{onConflict:'sku',defaultToNull:false}).select('sku');
       if(token!==rev)return;
       if(r.error||r.data?.length!==group.length)throw Error();
       done+=group.length;msg('Guardadas '+done+' de '+items.length);
     }
     if(token===rev){msg('Importación completada. '+done+' referencias guardadas.');$('mrUpload').value=''}
   }catch{if(token===rev)msg('Se confirmaron '+done+' de '+items.length+' referencias. Revisa el archivo y vuelve a validarlo. Los códigos no se duplican.',true)}
   finally{
     prepared=[];$('mrUpload').disabled=false;$('mrPreview').disabled=false;
     if(token===rev)await Promise.all([totals(),lookup()]);
   }
 }
 function init(client){
   db=client;if(bound)return;bound=true;
   $('mrAdmin').addEventListener('toggle',()=>{if($('mrAdmin').open)totals()});
   for(const [id,label] of families){const li=document.createElement('li');li.textContent=label+' · '+id;$('mrFamilyHelp').append(li)}
   $('mrLookup').oninput=()=>{++look;clearTimeout(timer);$('mrCurrent').replaceChildren();timer=setTimeout(lookup,300)};
   $('mrTemplate').onclick=()=>{
     const a=document.createElement('a');a.download='plantilla-repuestos.csv';
     a.href=URL.createObjectURL(new Blob(['\uFEFF'+fields+'\r\n'],{type:'text/csv;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
   };
   $('mrUpload').onchange=invalidate;$('mrPreview').onclick=preview;$('mrApply').onclick=apply;
 }
 return {init,reset,parse};
})();
