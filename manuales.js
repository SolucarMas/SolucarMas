/* Solucar Más · comparación con la documentación oficial.
   La consulta no incluye patente, número de motor, versión ni identificadores de cliente. */
(function(root){
 'use strict';
 const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase().replace(/\s+/g,' ');
 const modelCode=(v)=>{
   if(!Number.isInteger(v?.year)||v.year<1950||v.year>new Date().getFullYear()+1)return null;
   const brand=norm(v.brand),model=norm(v.model);
   if(brand==='HYUNDAI'&&/^(?:HYUNDAI )?ELANTRA(?: AD)?(?: (?:1[.,]6|2[.,]0)(?: (?:GLS?|AT|MT|MPI|[46]AT|[56]MT))*)?$/.test(model)&&v.year>=2017&&v.year<=2018){
     if(/\b(?:GT|SPORTBACK|TOURING|I30|HATCHBACK|MD|CN7)\b/.test(norm(v.version)))return null;
     return {id:'hy-elantra',year:v.year};
   }
   if(brand==='MAZDA'){
     const m=model.match(/^(?:MAZDA\s*)?(2|3|6|CX[- ]?(?:3|30|5|60|9|90)|MX[- ]?5)(?: (?:SEDAN|SPORT|HB|HATCHBACK|SDN|4P|5P|1[.,]5|2[.,][05]))*$/);
     if(m&&v.year>=2015)return {id:'mz-'+m[1].toLowerCase().replace(/^(cx|mx)[ -]?/,'$1-'),year:v.year};
   }
   return null;
 };
 const key=v=>{const code=modelCode(v);return code?code.id+'/'+code.year:''};
 const results=new Map(),requests=new Map();
 function section(p,f){
   if(p.mr){
     const {name,spec,family}=p.mr;
     if(family==='iluminacion'&&/^ampolleta (halogena|led)$/.test(norm(name).toLowerCase())&&/^(?:H\d{1,2}|900[56])\b/.test(norm(spec)))return 'light';
     if(family==='lubricantes'&&norm(name)==='ACEITE')return norm(spec).match(/^(?:5W-30|15W-40)\b/)?.[0];
     return;
   }
   const name=norm(p.name);
   if(f==='light'&&p.id==='bulb'&&/\bH7\b/.test(name)&&!/\bLED\b/.test(name))return 'light';
   if(f==='oil'&&['oil-5w30','oil-15w40'].includes(p.id))return name.match(/\b(?:5W-30|15W-40)\b/)?.[0];
   if(f==='coolant'&&p.id==='coolant')return 'coolant';
 }
 function trusted(d,q){
   if(d?.status!=='ready'||!d.specs||typeof d.url!=='string'||!Number.isFinite(Date.parse(d.checked_at)))return false;
   if(q.id==='hy-elantra')return d.model==='Elantra AD'&&d.url==='https://mail.hyundai.cl/page/assets/pdf/manual/elantra.pdf';
   const m=norm(d.edition).match(/^MODELO (20\d\d)(?:\s*-\s*(20\d\d)| (EN ADELANTE))?$/);
   if(!m||q.year<+m[1]||(!m[3]&&q.year>+(m[2]||m[1])))return false;
   return d.model==='MAZDA '+q.id.slice(3).toUpperCase()&&/^https:\/\/www\.mazda\.cl\/media\/[a-z0-9_-]+\/[a-z0-9_-]+\.pdf$/i.test(d.url);
 }
 const pause=ms=>new Promise(done=>setTimeout(done,ms));
 async function load(v,retry=false){
   const q=modelCode(v),k=key(v),cfg=root?.SOLUCAR_AUTH_CONFIG;
   if(!q||!cfg?.publishableKey||!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(cfg.url))return null;
   if(requests.has(k))return requests.get(k);
   if(!retry&&results.get(k)?.until>Date.now())return results.get(k).data;
   const task=(async()=>{
     let data={status:'unavailable'};
     try{
       for(let i=0;i<3;i++){
         const r=await fetch(cfg.url.replace(/\/$/,'')+'/functions/v1/manuales-vehiculo',{
           method:'POST',headers:{apikey:cfg.publishableKey,'Content-Type':'application/json'},body:JSON.stringify(q),
           signal:AbortSignal.timeout(20000),referrerPolicy:'no-referrer',credentials:'omit'});
         if(!r.ok)break;
         const d=await r.json();
         if(d?.status==='pending'&&i<2){await pause(1900*(i+1));continue}
         if(trusted(d,q))data=d;
         else if(d?.status==='missing')data={status:'missing'};
         break;
       }
     }catch{/* Si falla el manual, siguen disponibles la ficha y la consulta manual. */}
     results.set(k,{data,until:Date.now()+(data.status==='unavailable'?60000:1800000)});
     return data;
   })();
   requests.set(k,task);
   try{return await task}finally{requests.delete(k)}
 }
 function evaluate(p,v,f,base,d){
   const part=section(p,f),q=modelCode(v);
   if(!q||!part||!base||base.level==='superficie'||base.level==='revision')return base;
   const pending=base.level==='desconocida'||base.level==='parcial';
   if(!trusted(d,q)){
     if(!pending||p.mr)return base;
     return {...base,manualError:d?.status==='unavailable',hint:d?.status==='unavailable'?'No pudimos consultar el manual. Puedes volver a intentarlo o comparar los datos a mano.':'No encontramos una edición inequívoca para ese modelo y año. Puedes comparar los datos a mano.'};
   }
   const spec=d.specs[part];
   const ad=q.id==='hy-elantra',adKnown=/\bAD\b/.test(norm(v.model)+' '+norm(v.version));
   const src={title:d.manufacturer+' · '+d.model,edition:d.edition,url:d.url,checked:d.checked_at};
   if(!Number.isInteger(spec?.page)||spec.page<1||spec.page>1600)return p.mr?{...base,referenceOnly:src}:pending?{...base,referenceOnly:src,hint:'El manual localizado no permite confirmar este dato automáticamente. Comprueba la versión o compara el dato a mano.'}:base;
   const source={...src,url:d.url+'#page='+spec.page,page:spec.page};
   const result=(text,hint,rows=[],extra={})=>({...base,kind:'warn',level:'parcial',rule:undefined,missing:[],text,hint,manual:{source,rows,...extra}});
   if(p.mr&&part==='light'){
     // La tabla se refiere a los faros delanteros, no al resto de las luces.
     const raw=norm(p.mr.spec).split(' ')[0],canonical=x=>({9005:'HB3',9006:'HB4'})[x]||x;
     const type=canonical(raw),watts=Number(norm(p.mr.spec).match(/\b(\d{1,3})\s*W\b/)?.[1]);
     const led=/\bLED\b/.test(norm(p.mr.name));
     let positions=[];
     if(ad&&spec.layout==='ad'&&spec.high?.[0]==='H7'&&spec.low?.[0]==='HB3'&&spec.low?.[2]==='D5S'&&spec.shared?.[0]==='D8S'){
       positions=[['Alta A/B/C',...spec.high],['Baja A/B',...spec.low.slice(0,2)],['Baja C',...spec.low.slice(2)],['Alta y baja D',...spec.shared]];
     }else if(!ad&&spec.layout==='halogen'&&Array.isArray(spec.low)&&Array.isArray(spec.high)){
       positions=[['Baja',...spec.low],['Alta sin luz diurna',...spec.high.slice(0,2)],['Alta con luz diurna',...spec.high.slice(2)]];
     }else if(!ad&&spec.layout==='led'){
       return result('Faro LED de fábrica','El manual indica faros LED de fábrica. El tipo de conector de una ampolleta de recambio no acredita que sirva para ese conjunto óptico.',[['Faros originales','LED']]);
     }
     if(!positions.length||positions.some(([,c,w])=>typeof c!=='string'||!Number.isInteger(w)||w<1))return base;
     const rows=positions.map(([pos,c,w])=>[pos,c+' · '+w+' W']);
     const listed=positions.filter(([,c])=>canonical(c)===type);
     const compatible=listed.filter(([,c,w])=>!led&&w===watts);
     const name=raw===type?type:raw+' ('+type+')';
     const compare=pos=>{
       const [,code,w]=positions.find(r=>r[0]===pos);
       if(ad&&!adKnown)return ['revision','Confirma si tu vehículo es de la serie AD. En esa serie se indica '+code+' de '+w+' W.'];
       if(canonical(code)!==type)return ['incompatible','No compatible para esa posición. El manual indica '+code+' y esta ampolleta es '+name+'.'];
       if(led||!watts)return ['revision','Coincide el código, pero hay que revisar la tecnología de la luz y su potencia.'];
       if(w!==watts)return ['incompatible','La potencia no coincide. El manual indica '+w+' W y esta ampolleta es de '+watts+' W.'];
       return ['parcial','Coinciden el tipo y los '+w+' W. Confirma que llevas el faro seleccionado y el mismo voltaje.'];
     };
     const hint=compatible.length?'Coinciden tipo y potencia en '+compatible.map(r=>r[0]).join(', ')+'. Verifica el faro instalado y el voltaje.':
       listed.length?'Coincide el tipo '+name+'. Verifica la potencia y la tecnología de la luz.':'La '+name+' no figura en las posiciones de la tabla. Esta comparación solo cubre los faros indicados.';
     if(!listed.length&&ad&&adKnown)return {...result('No compatible con estos faros',hint,rows,{question:{label:'¿Qué luz vas a cambiar?',choices:positions.map(x=>x[0]),compare}}),kind:'bad',level:'incompatible'};
     return result(ad&&!adKnown?'Verifica la serie AD':compatible.length?'Coincide para una posición':'Revisar tipo de faro',
       (ad&&!adKnown?'Datos de la serie AD. ':'')+hint,rows,{match:compatible.length>0,question:{label:'¿Qué luz vas a cambiar?',choices:positions.map(x=>x[0]),compare}});
   }
   let out;
   if(part==='light'&&ad&&spec.layout==='ad'){
     const {high,low,shared}=spec;
     if(!high||!low||!shared||high[0]!=='H7'||high[1]!==55||low[0]!=='HB3'||low[2]!=='D5S'||shared[0]!=='D8S')return base;
     const watts=norm(p.name+' '+p.details).match(/\b(\d{1,3})\s*W\b/)?.[1];
     const extra=watts&&+watts!==high[1]?'La potencia publicada no coincide con la exigida.':watts?'Confirma el tipo de faro instalado.':'Falta confirmar que la ampolleta a la venta sea de '+high[1]+' W.';
     out=result(adKnown?'H7 solo para luz alta en A, B y C':'Verifica si es la serie AD',
       (adKnown?'':'Estos datos corresponden al Elantra AD. ')+'La H7 no corresponde a la luz baja de esta edición. '+extra,
       [['Alta · A, B y C',high[0]+' · '+high[1]+' W'],['Baja · A y B',low[0]+' · '+low[1]+' W'],['Baja · C',low[2]+' · '+low[3]+' W'],['Alta y baja · D',shared[0]+' · '+shared[1]+' W']],
       {match:true,question:{label:'¿Qué luz vas a cambiar?',choices:['Baja','Alta','Faro combinado'],compare:x=>x==='Alta'?['parcial','En el AD con faros A, B o C, la luz alta usa H7 de 55 W. '+extra]:['incompatible',x==='Baja'?'La H7 no sirve para la luz baja de los faros AD indicados.':'El faro AD tipo D usa una D8S para ambas luces. No usa H7.']}});
   }else if(part==='light'&&!ad&&spec.layout==='led'){
     out=result('El manual indica faros LED','Esta H7 halógena no sirve en los faros LED de fábrica indicados en la tabla. Si tu versión trae otro conjunto óptico, verifica su referencia.',[['Faros originales','LED']]);
   }else if(part==='light'&&!ad&&spec.layout==='halogen'&&spec.low&&spec.high){
     const [code,w]=spec.low,[h1,w1,h2,w2]=spec.high;
     out=result('Revisa los faros halógenos',code==='H7'?'La luz baja halógena indica H7. Verifica la potencia del producto.':'La H7 no figura en las posiciones halógenas de esta tabla. Comprueba si llevas luces diurnas de fábrica.',
       [['Baja',code+' · '+w+' W'],['Alta sin luz diurna',h1+' · '+w1+' W'],['Alta con luz diurna',h2+' · '+w2+' W']],{match:[code,h1,h2].includes('H7')});
   }else if(part==='coolant'&&['FL-22','EG'].includes(spec.code)){
     out=result('Refrigerante por confirmar','La ficha del producto no acredita esta especificación. Revisa la etiqueta antes de comprar.',[['Manual',spec.code==='EG'?'Etilenglicol para radiador de aluminio':'Tipo FL-22']]);
   }else if(spec.grade===part&&/W-/.test(part)){
     out=result('Grado citado en el manual','El grado aparece entre las opciones de la edición. La selección depende del motor, la temperatura y las normas del fabricante. La ficha del aceite no acredita todas esas condiciones.',[['Viscosidad','SAE '+part]],{match:true});
   }
   if(!out)return base;
   if(ad&&!adKnown&&part!=='light')out.hint='Confirma que sea un Elantra AD. '+out.hint;
   if(!pending){
     if(base.level==='verificada'&&part==='light')return {...out,text:'Confirma la posición del faro',level:'revision',rule:base.rule};
     return base;
   }
   return out;
 }
 function combine(p,v,f,base){
   const k=key(v);
   if(!base||!section(p,f)||!k)return base;
   if(requests.has(k)&&['desconocida','parcial'].includes(base.level))
     return {...base,text:'Consultando el manual…',hint:'Buscando las especificaciones del fabricante para este modelo y año.',manualBusy:true,missing:[]};
   const cached=results.get(k);
   return cached?.until>Date.now()?evaluate(p,v,f,base,cached.data):base;
 }
 const api={modelCode,key,section,load,combine,evaluate};
 if(root)root.SMManual=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:null);
