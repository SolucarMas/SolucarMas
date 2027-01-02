/* Solucar Más · IA local para orientar la compra.
   k-NN con n-gramas TF-IDF identifica la familia. Sólo la evidencia técnica puede confirmar.
   La patente no forma parte del modelo ni se envía a otros servicios. */
(function(root){
 'use strict';
 const norm=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
 const examples={
   oil:['aceite de motor sintético','aceite multigrado diesel','lubricante de motor 5w30','aceite para motor 10w40','aceite motor mineral'],
   oilfilter:['filtro de aceite','filtro aceite motor','filtro lubricante','filtro de aceite universal'],
   air:['filtro de aire para motor','filtro de aire motor','filtro de admisión','elemento filtrante de aire'],
   cabin:['filtro de polen','filtro de cabina','filtro de aire acondicionado','filtro de habitáculo'],
   pads:['pastillas de freno delanteras','pastilla freno','juego pastillas frenos traseras','balatas de freno'],
   light:['ampolleta halógena H7','bombilla de faro','ampolleta para foco delantero','lámpara halógena','ampolleta de auto'],
   wipers:['limpiaparabrisas','plumilla limpiaparabrisas','escobilla delantera','plumillas de auto'],
   coolant:['refrigerante de motor','anticongelante','líquido refrigerante radiador','coolant'],
   upholstery:['shampoo para alfombras y tapices','limpia tapiz','limpiador de telas','champú tapicería'],
   rubber:['renovador de gomas negro','renovador de neumáticos en espuma','renovador de gomas incoloro','abrillantador de neumáticos'],
   paint:['cera líquida','shampoo automotriz','lavado en seco','shampoo de auto','cera para carrocería'],
   plastic:['silicona','silicona en spray','silicona para tablero','silicona aerosol'],
   degreaser:['desengrasante','limpiador desengrasante','quita grasa'],
   kit:['tripack de limpieza','kit de limpieza automotriz','pack de limpieza'],
 };
 const features=s=>{
   const out=new Set();
   for(const w of norm(s).replace(/[^a-z0-9]+/g,' ').split(' ')){
     if(w.length<3||['para','del','por','con','jet','motorlife','unidad'].includes(w))continue;
     const word='^'+w+'$';
     for(let i=0;i+3<=word.length;i++)out.add(word.slice(i,i+3));
   }
   return out;
 };
 const docs=Object.entries(examples).flatMap(([label,rows])=>rows.map(s=>({label,terms:features(s)})));
 const df=new Map();
 for(const d of docs)for(const t of d.terms)df.set(t,(df.get(t)||0)+1);
 const weight=t=>(1+Math.log((docs.length+1)/(1+(df.get(t)||0))))**2;
 const length=v=>Math.sqrt([...v].reduce((a,t)=>a+weight(t),0))||1;
 for(const d of docs)d.len=length(d.terms);
 const cache=new Map();
 function family(name){
   if(cache.has(name))return cache.get(name);
   const input=features(name),len=length(input);
   const near=docs.map(d=>({label:d.label,score:[...input].reduce((a,t)=>a+(d.terms.has(t)?weight(t):0),0)/(len*d.len)})).sort((a,b)=>b.score-a.score).slice(0,5);
   const votes={};
   for(const {label,score} of near)votes[label]=(votes[label]||0)+score**3;
   const [best,second]=Object.entries(votes).sort((a,b)=>b[1]-a[1]);
   const result=near[0].score<.48||best[1]<(second?.[1]||0)*1.35?'other':best[0];
   if(cache.size>500)cache.clear();cache.set(name,result);return result;
 }
 const guides={
   oil:'Compara la viscosidad SAE y las normas API, ACEA o aprobaciones que exige el manual. El grado por sí solo no confirma el aceite.',
   oilfilter:'Compara el código original (OEM), la rosca y el diámetro de la junta. La palabra “universal” no garantiza el encaje.',
   air:'Revisa el código del filtro de motor, su forma y sus medidas. Pueden cambiar según la motorización.',
   cabin:'Comprueba el código y las medidas del filtro de habitáculo de tu versión.',
   pads:'Comprueba el eje, el sistema de frenos y el código de la pastilla original. Un mismo modelo puede tener distintas pinzas.',
   light:'Comprueba el tipo de ampolleta, voltaje y potencia para el faro que vas a reemplazar. Las luces altas y bajas pueden usar piezas distintas.',
   wipers:'Revisa la longitud y el anclaje de la plumilla. El lado del conductor y el del acompañante pueden usar medidas distintas.',
   coolant:'Contrasta la norma del refrigerante con la indicada en el manual. El color por sí solo no confirma la compatibilidad.',
   other:'Pide la referencia de la pieza para tu versión y compárala con el código original (OEM).'
 };
 const surfaces={
  upholstery:['Alfombras y tapices de tela','El tipo de tapiz depende del equipamiento. Para cuero u otros materiales, revisa la etiqueta.'],
  rubber:['Gomas y costados de neumáticos','Comprueba el material y el acabado antes de usarlo.'],
  paint:['Carrocería','Confirma en la etiqueta el tipo de pintura y acabado, especialmente si es mate o tiene vinilo.'],
  plastic:['Tablero, plásticos y vinilo','Revisa el material y el acabado de la zona que quieres tratar.'],
  degreaser:['Zonas con grasa','Revisa qué materiales y dilución permite el envase antes de aplicarlo.'],
  kit:['Cuidado interior y exterior','Cada envase tiene su uso. Revisa por separado la silicona, la cera y el renovador de neumáticos.']
 };
 const cleanFamilies={ 'jet-shampoo-alfombras-tapices-5l':'upholstery','jet-renovador-gomas-incoloro-5l':'rubber','jet-renovador-gomas-negro-5l':'rubber','jet-shampoo-automotriz':'paint','jet-cera-liquida-5l':'paint','jet-lavado-en-seco-5l':'paint','jet-desengrasante-5l':'degreaser','jet-silicona-5l':'plastic','motorlife-shampoo-automotriz-2l':'paint','motorlife-tripack-limpieza':'kit','motorlife-renovador-neumaticos-650cc':'rubber','motorlife-silicona-spray-450cc':'plastic' };
 const validYear=y=>Number.isInteger(y)&&y>=1950&&y<=new Date().getFullYear()+1;
 const validText=t=>typeof t==='string'&&!['','-','*','s/i','no informado','sin datos','n/a','desconocido','sin informacion','sin especificar','no aplica','s/d','n/d','nd','null','undefined','0'].includes(norm(t));
 const specifications={brand:'marca',model:'modelo',year:'año',engine:'motor',version:'versión'};
 function match(rule,v){
   if(!rule||rule.enabled===false||!['fits','excluded'].includes(rule.verdict)||!validText(rule.brand)||!validText(rule.model)||!validText(rule.source)||rule.source.trim().length<4||
     !Number.isInteger(rule.year_from)||!Number.isInteger(rule.year_to)||rule.year_from<1950||rule.year_to>2100||rule.year_to<rule.year_from)return null;
   const missing=[],verified=[];
   for(const [key,title] of Object.entries(specifications)){
     if(key==='year'){
       if(!validYear(v.year))missing.push(title);
       else if(v.year<rule.year_from||v.year>rule.year_to)return null;
       else verified.push(title);
     }else{
       if(['engine','version'].includes(key)&&rule[key]==='*')continue;
       if(!validText(rule[key]))return null;
       if(!validText(v[key]))missing.push(title);
       else if(norm(v[key])!==norm(rule[key]))return null;
       else verified.push(title);
     }
   }
   return {rule,missing,verified};
 }
 // Vecino más cercano para variantes de nombre. Sólo orienta la revisión, nunca da un sí o un no.
 function similarVariant(rules,v){
   if(!validText(v.brand)||!validText(v.model)||!validYear(v.year))return null;
   const input=features(v.model),len=length(input);
   let best=null,score=.67;
   for(const r of rules){
     if(!match(r,{})||norm(r.brand)!==norm(v.brand)||v.year<r.year_from||v.year>r.year_to)continue;
     const model=features(r.model);
     const sim=norm(r.model)===norm(v.model)?1:[...input].reduce((a,t)=>a+(model.has(t)?weight(t):0),0)/(len*length(model));
     if(sim<=score)continue;
     const different=['model','engine','version'].filter(k=>r[k]!=='*'&&validText(v[k])&&norm(v[k])!==norm(r[k]));
     if(different.length){best=different.map(k=>specifications[k]);score=sim}
   }
   return best;
 }
 const isBEV=v=>['bev','100% electrico','100% electrica','electrico puro','electrico a bateria','battery electric','battery electric vehicle'].includes(norm(v.fuel))||
   ['electrico','electrica','electricidad','electric'].includes(norm(v.fuel))&&['electrico','electric','bev','100% electrico'].includes(norm(v.engine));
 const result=(kind,level,text,hint,extra={})=>({kind,level,text,hint,...extra});
 const unknown=(hint,extra)=>result('unknown','desconocida','Por confirmar',hint,extra);
 function assessCatalog(p,v){
   if(!p||p.quoteOnly)return null;
   const f=family(p.name),guide=guides[f]||guides.other;
   const surface=norm(p.category)==='limpieza'&&cleanFamilies[p.id]===f&&surfaces[f];
   const known=v&&(validText(v.brand)||validText(v.model));
   if(!known&&!surface)return result('neutral','desconocida','Ver si me sirve',guide);
   const rules=!p.rulesError&&Array.isArray(p.applications)?p.applications.filter(r=>r&&(!r.product_id||r.product_id===p.id)&&(!r.product_name||r.product_name===p.name)):[];
   const hits=known?rules.map(r=>match(r,v)).filter(Boolean):[];
   const full=hits.filter(h=>!h.missing.length),denied=full.find(h=>h.rule.verdict==='excluded'),allowed=full.find(h=>h.rule.verdict==='fits');
   const evConflict=known&&isBEV(v)&&!/hibrid|hybrid|hev|range extender|gasolina|bencina|diesel/i.test(norm([v.version,v.engine,v.model].join(' ')))&&
     (f==='oil'&&['oil-5w30','oil-15w40'].includes(p.id)||f==='oilfilter'&&p.id==='filter-oil');
   if((allowed&&(denied||evConflict||hits.some(h=>h.missing.length&&h.rule.verdict==='excluded')))||(denied&&hits.some(h=>h.missing.length&&h.rule.verdict==='fits')))
     return result('warn','revision','Revisar versión','Hay datos contradictorios o una posible exclusión para este vehículo. Consulta con Solucar Más antes de comprar.');
   if(denied)return result('bad','incompatible','No compatible','La ficha técnica excluye esta pieza para los datos de tu vehículo.',{rule:denied.rule});
   if(evConflict)return result('bad','incompatible','No corresponde','El vehículo figura como eléctrico puro. Este producto se usa en el circuito de aceite de un motor de combustión. Si es híbrido, corrige los datos antes de continuar.');
   if(allowed)return result('ok','verificada','Compatible según ficha','Los datos del vehículo coinciden con la aplicación registrada para este producto.',{rule:allowed.rule});
   if(surface)return result('surface','superficie','Depende de la superficie',surface[0]+'. '+surface[1]+' La patente no identifica el material.',{surface:surface[0]});
   const pending=hits.sort((a,b)=>a.missing.length-b.missing.length)[0];
   if(pending)return result('warn','parcial','Faltan datos','Para revisar esta aplicación, completa '+pending.missing.join(', ')+'. '+guide,{missing:pending.missing});
   const missing=Object.keys(specifications).slice(0,4).filter(k=>k==='year'?!validYear(v.year):!validText(v[k])).map(k=>specifications[k]);
   const diff=similarVariant(rules,v);
   if(diff)return result('warn','revision','Revisar variante','Encontramos una ficha parecida, pero difiere en '+diff.join(' y ')+'. Verifica esos datos antes de comprar. '+guide,{missing});
   const context=p.rulesError?'No pudimos consultar la ficha técnica.':rules.length?'No hay una aplicación exacta para estos datos.':'Todavía no hay una ficha técnica verificada para esta pieza.';
   return unknown(context+' '+guide,{missing});
 }
 // El dato que aporta el comprador sólo vale para la consulta abierta.
 function question(p){
   const f=family(p.name);
   if(p.id==='bulb'&&f==='light'&&/\bH7\b/i.test(p.name))return {
    label:'¿Qué tipo indica el manual para esa luz?',choices:['H7','H4','H1','H11','Otro tipo'],
    compare:x=>x==='H7'?['parcial','Coincide el tipo H7. Confirma también el voltaje, la potencia y el faro de tu versión.']:['incompatible','No compatible para esa luz. Esta ampolleta es H7 y elegiste '+x.toLowerCase().replace(/^h/,'H')+'.']};
   if(f==='oil'&&['oil-5w30','oil-15w40'].includes(p.id)){
     const grade=p.name.match(/\b\d{1,2}W-\d\d\b/i)?.[0];if(!grade)return null;
     return {label:'¿Qué grado SAE indica tu manual?',choices:['0W-20','5W-30','5W-40','10W-40','15W-40'],
       compare:x=>x===grade?['parcial','Coincide el grado '+x+'. Aún hay que comprobar las normas y aprobaciones del fabricante.']:['revision','El grado indicado ('+x+') es distinto al de este aceite ('+grade+'). Revisa si el fabricante admite ambos.']};
   }
   if(p.id==='pads'&&f==='pads'&&/delanteras/i.test(p.name))return {label:'¿Para qué eje buscas pastillas?',choices:['Delantero','Trasero'],compare:x=>x==='Trasero'?['incompatible','No compatible para el eje trasero. Estas pastillas son delanteras.']:['parcial','Coincide el eje delantero. Falta verificar la pinza y el código de la pastilla.']};
   return null;
 }
 // Las listas del proveedor son parciales. Las coincidencias aproximadas sirven
 // para orientar la consulta, nunca para autorizar una pieza o excluir otra marca.
 const words=s=>norm(s).replace(/[^a-z0-9]+/g,' ').trim();
 const compact=s=>words(s).replaceAll(' ','');
 function modelName(brand,model){
   let m=words(model),b=words(brand);
   if(m.startsWith(b+' '))m=m.slice(b.length+1);
   if(b==='mazda')m=m.replace(/^mazda(?=[236]\b)/,'');
   return m;
 }
 // La serie puede ir dentro del modelo de la patente y después de la
 // cilindrada en la ficha. Se mantiene al comparar, se separa al buscar.
 function modelForSearch(v){
   if(!v?.model)return '';
   const model=modelName(v.brand,v.model.replace(/\s+\d[.,]\d\s*l?(?:\s+(?:at|mt|aut|manual|automatic[oa]|[45678][am]t))?\s*$/i,''));
   if(compact(v.brand)==='hyundai'&&/^elantra (ad|md|j2)$/.test(model))return 'elantra';
   if(compact(v.brand)==='chevrolet'&&/^aveo t2(00|50|55)$/.test(model))return 'aveo';
   if(compact(v.brand)==='mazda'&&/^(?:cx|mx|bt) \d+$/.test(model))return compact(model);
   return model;
 }
 function matchMR(a,v){
   if(!Array.isArray(a)||a.length!==4||!validText(a[0])||!validText(a[1])||
     !Number.isInteger(a[2])||!Number.isInteger(a[3])||a[2]<1900||a[3]>2100||a[3]<a[2]||
     !validText(v?.brand)||!validText(v.model)||compact(a[0])!==compact(v.brand))return null;
   const variant=modelName(a[0],a[1]);
   const size=variant.match(/ (800|850|[1-9]\d00)(?: |$)/);
   const base=size?variant.slice(0,size.index):variant;
   const model=modelName(v.brand,v.model.replace(/\s+\d[.,]\d\s*l?(?:\s+(?:at|mt|aut|manual|automatic[oa]|[45678][am]t))?\s*$/i,''));
   if(!base||!model)return null;
   const version=validText(v.version)?words(v.version):'';
   const engine=validText(v.engine)&&!v.enginePending?v.engine:'';
   const full=compact(modelName(v.brand,v.model))===compact(variant);
   const series=model.startsWith(base+' ')?model.slice(base.length+1):'';
   const seriesMatch=!!series&&modelForSearch(v)===base&&variant.split(' ').includes(series);
   const same=seriesMatch||compact(base)===compact(model)||compact(base)===compact(model+' '+version)||full;
   if(!same&&!base.startsWith(model+' ')&&!model.startsWith(base+' '))return null;
   const year=validYear(v.year),inYears=year&&v.year>=a[2]&&v.year<=a[3];
   const missing=[],conflicts=[];let volume,engineCode;
   if(!same)missing.push('versión');
   if(!year)missing.push('año');
   const detail=words([v.model,version,engine,v.fuel].join(' ')),has=t=>(' '+detail+' ').includes(' '+t+' ');
   if(size){
     // Leer los decimales antes de normalizar el texto de la versión.
     const sizes=norm([engine,v.model,v.version].join(' ')).matchAll(/\b(\d)[.,](\d)\s*l?\b|\b(800|850|[1-9]\d00)\s*(?:cc|cm3)?\b/g);
     const cc=Array.from(sizes,m=>m[3]?+m[3]:1000*Number(m[1])+100*Number(m[2]));
     const unique=[...new Set(cc)];
     volume={expected:+size[1],actual:unique[0],ambiguous:unique.length>1};
     if(volume.ambiguous)missing.push('cilindrada');
     else if(unique.length&&unique[0]!==volume.expected)conflicts.push('cilindrada');
     const tokens=variant.slice(size.index+size[0].length).split(' ').filter(Boolean);
     const hySeries=base==='elantra'&&compact(a[0])==='hyundai';
     const codes=tokens.filter(t=>!(hySeries&&['gamma','cvvt','ad','md','j2'].includes(t))&&!/^(?:do[h]?c|sohc|ohc|valv|valvulas|v|[0-9]+v?|l[3468]|v[68]|mpi|mpfi|mfi|dohc|16valv|diesel|dies)$/.test(t));
     const gen=hySeries&&tokens.find(t=>['ad','md','j2'].includes(t));
     if(gen&&!has(gen))missing.push('serie');
     const first=codes[0]||'';
     if((/^(?=.*[a-z])(?=.*\d)[a-z0-9]{3,9}$/.test(first)&&!/^(?:\dwd|euro\d|[a-z]\d{3}|\d+(?:cid|cv|vel|v|[ank]))$/.test(first))||['lcu','wlc','wlat'].includes(first))
       engineCode=first.toUpperCase();
     if(codes.length&&!has(codes[0]))missing.push('código de motor');
     else if(!codes.length&&!cc.length)missing.push('cilindrada');
     if(codes.slice(1).some(t=>!has(t)))missing.push('versión');
     if(tokens.includes('diesel')||tokens.includes('dies')){
       if(/\b(gasolina|bencina|nafta|gasoline|petrol|electrico)\b/.test(detail))conflicts.push('combustible');
       else if(!has('diesel')&&!has('dies')&&!has('petroleo'))missing.push('combustible');
     }
     if((tokens.includes('4wd')&&has('2wd'))||(tokens.includes('2wd')&&(has('4wd')||has('awd'))))conflicts.push('tracción');
   }
   const exact=same&&inYears&&!missing.length&&!conflicts.length;
   return {app:a,exact,same,inYears,volume,engineCode,missing:[...new Set(missing)],conflicts,
     rank:exact?100:(same?30:0)+(inYears?20:0)-(conflicts.length?10:0)-missing.length};
 }
 function assessMR(p,v){
   const f=family(p.name),lamp=/^ampolleta\b/i.test(p.name);
   const grade=p.family==='lubricantes'&&/^\d{1,2}W-\d{2}\b/i.test(p.spec);
   const special=lamp||['lubricantes','baterias-para-auto','selladores-y-adhesivos'].includes(p.family);
   const guide=lamp?guides.light:p.name==='Bujía'?'Comprueba la referencia de la bujía y el tipo de motor antes de instalarla.':grade?guides.oil:p.family==='lubricantes'?'Comprueba el tipo de transmisión y la especificación del fluido.':
     p.family==='baterias-para-auto'?'Compara las medidas, la polaridad, la tecnología, los Ah y la corriente de arranque.':
     p.family==='selladores-y-adhesivos'?'Comprueba la superficie, los fluidos y la temperatura de uso.':guides[f]||guides.other;
   if(!validText(v?.brand)||!validText(v?.model))return result('neutral','desconocida','Revisar por patente','Identifica tu vehículo para comparar modelo, año y versión con esta pieza.');
   const hits=(p.applications||[]).map(a=>matchMR(a,v)).filter(Boolean).sort((a,b)=>b.rank-a.rank);
   const hit=hits[0],extra={app:hit?.app},needs=special||!hit?.exact;
   if(isBEV(v)&&!/\b(hibrido|hybrid|phev|hev|gasolina|bencina|diesel|range extender)\b/.test(words([v.version,v.engine,v.model].join(' ')))&&
       (grade||['Filtro de aceite','Bujía','Juego de cables de bujía','Bobina de encendido'].includes(p.name)))
     return result('bad','incompatible','No compatible','Tu vehículo figura como eléctrico puro y esta pieza es para un motor de combustión. Comprueba el tipo de motor si es híbrido.');
   if(!needs)return result('ok','verificada','Compatible según ficha','La ficha incluye tu modelo y año'+(hit.engineCode?' con motor '+hit.engineCode:'')+'. '+guide,extra);
   if(hit?.exact)return result('warn','parcial','Verificar especificación','Coinciden el modelo y el año. '+guide,extra);
   if(!hit){
     const byMake=(p.applications||[]).some(a=>compact(a?.[0])===compact(v.brand));
     const car=[v.brand,v.model,v.year].filter(Boolean).join(' ');
     const why=!p.applications?.length?'Todavía falta la ficha técnica de esta pieza.':
        byMake?'La ficha incluye otros modelos de '+v.brand+', pero no registra una aplicación para tu '+v.model+'.':
        'La ficha de este código no incluye '+v.brand+'.';
     return result('unknown','desconocida','Sin ficha para tu modelo',why+' Antes de pedirlo para '+car+', verifica el código original de la pieza.');
   }
   if(!validYear(v.year))return result('warn','parcial','Falta el año','Completa el año del vehículo para comparar las versiones disponibles.',extra);
   const same=hits.filter(x=>x.same),inRange=same.filter(x=>x.inYears);
   if(same.length&&!inRange.length){
     const scoped=same.find(x=>!x.missing.length&&!x.conflicts.length);
     if(scoped&&!special&&!hits.some(x=>x.inYears))return result('bad','incompatible','No compatible según ficha','El año '+v.year+' queda fuera de los años publicados para esta versión. Si tienes otro código de pieza, consúltanos.',{app:scoped.app});
     return result('warn','revision','Año fuera de ficha','El año '+v.year+' no figura en los rangos de esta ficha. Solicita una revisión por código original.',extra);
   }
   if(inRange.length&&inRange.every(x=>x.conflicts.length)){
     const liters=n=>(n/1000).toLocaleString('es-CL',{minimumFractionDigits:1,maximumFractionDigits:2})+' L';
     const reason=hit.conflicts[0]==='cilindrada'?
       'Tu vehículo indica '+liters(hit.volume.actual)+' y la versión de esta ficha indica '+liters(hit.volume.expected)+'.':
       'El dato de '+hit.conflicts[0]+' difiere de las aplicaciones registradas para ese modelo y año.';
     return special?result('warn','revision','Revisar motor',reason,extra):result('bad','incompatible','No compatible según ficha',reason+' Confirma el código de motor.',extra);
   }
   const recorded=validText(v.engine)&&!v.enginePending&&/\b(?=[a-z0-9]*[a-z])(?=[a-z0-9]*[0-9])[a-z0-9]{3,9}\b/i.test(v.engine.replace(/\d+\s*(?:cc|cm3|l)\b/ig,''));
   const engines=recorded?[]:[...new Set(inRange.filter(x=>!x.conflicts.length&&x.engineCode&&x.missing.includes('código de motor')&&!x.volume?.ambiguous).map(x=>x.engineCode))];
   if(recorded&&hit.same&&hit.inYears&&hit.engineCode&&hit.missing.includes('código de motor'))return result('warn','revision','Revisar código de motor','La ficha indica '+hit.engineCode+' y el código registrado no coincide. Comprueba la versión antes de pedir esta pieza.',extra);
   if(engines.length&&hit.same&&hit.inYears&&hit.missing.includes('código de motor')&&!hit.conflicts.length){
     const missing=hit.missing.filter(x=>x!=='código de motor');
     const why=engines.length===1?'Esta pieza figura para el motor '+engines[0]+'.':'Los motores indicados son '+engines.join(', ')+'.';
     return result('warn','parcial','Falta confirmar el motor','Coinciden el modelo y el año. '+why+(missing.length?' Revisa también '+missing.join(' y ')+'.':''),{...extra,engines});
   }
   const lacks=hit.missing.length?hit.missing.join(' y '):'la versión exacta';
   return result('warn','parcial',hit.missing.includes('código de motor')?'Revisar motor':'Revisar versión',
     'Para distinguir esta variante, confirma '+lacks+'. '+guide,extra);
 }
 // Solo se comparan códigos completos que aparecen en la aplicación de este
 // modelo y año. No se deduce un motor a partir de la cilindrada ni la placa.
 function compareEngine(p,v,input){
   const code=norm(input).toUpperCase();
   if(!/^(?=.*[A-Z])[A-Z0-9]{2,9}$/.test(code)||/\d{5}/.test(code))
     return {error:'Ingresa solo el código corto del motor, sin el número de serie ni la patente.'};
   const state=assessMR(p,v);
   if(!state.engines?.length)return {error:'Revisa primero los datos del vehículo.'};
   if(!state.engines.includes(code))
     return {error:'El código ingresado no coincide con los motores indicados para este modelo y año. Revisa el código o solicita una verificación antes de pedir la pieza.'};
   const next={...v,engine:[v.enginePending?'':v.engine,code].filter(Boolean).join(' '),enginePending:false};
   return {code,vehicle:next,state:reviewMR(p,next)};
 }
 function fitDetails(st,v){
   if(!st.app||st.manual||st.manualBusy||!validText(v?.model))return [];
   const m=matchMR(st.app,v);
   if(!m)return [];
   const ranges=m.app[2]===m.app[3]?String(m.app[2]):m.app[2]+'–'+m.app[3];
   const steps=[['Modelo',m.same?'Coincide':'Revisar versión',m.same?'ok':'warn'],
     ['Año',!validYear(v.year)?'Falta el año':ranges,!validYear(v.year)?'warn':m.inYears?'ok':'bad']];
   if(m.volume){
     const cap=m.volume.expected.toLocaleString('es-CL')+' cc';
     steps.push(['Cilindrada',m.volume.ambiguous?'Datos distintos':cap,m.volume.ambiguous?'warn':m.conflicts.includes('cilindrada')?'bad':m.volume.actual||m.engineCode&&!m.missing.includes('código de motor')?'ok':'warn']);
   }
   if(m.engineCode)steps.push(['Motor',m.engineCode,m.missing.includes('código de motor')?'warn':'ok']);
   return steps;
 }
 function alternative(p,candidate,v){
   if(!candidate||p.sku===candidate.sku||p.family!==candidate.family||words(p.name)!==words(candidate.name))return null;
   const position=x=>(words(x).match(/\b(?:delanter[ao]|traser[ao]|izquierd[ao]|derech[ao])\b/g)||[]).sort().join(' ');
   if(position(p.spec)!==position(candidate.spec))return null;
   const s=reviewMR(candidate,v);
   if(s.kind==='ok'||(s.engines?.length&&s.level==='parcial'))return s;
   return null;
 }
 function partQuestion(p){
   if(p.family==='iluminacion'&&/^ampolleta\b/i.test(p.name)){
     const raw=String(p.spec).match(/^(H\d{1,2}|9005|9006)\b/i)?.[1]?.toUpperCase();
     if(!raw)return null;
     const code=({9005:'HB3',9006:'HB4'})[raw]||raw;
     return {label:'¿Qué tipo indica el manual para esa luz?',choices:['H1','H4','H7','H11','H27','HB3 / 9005','HB4 / 9006'],
       compare:x=>x.split(' ')[0]===code?['parcial','Coincide el tipo. Faltan la potencia, la tecnología y el voltaje del faro.']:['incompatible','No compatible para esa posición. La ficha indica '+raw+' y tu manual indica '+x+'.']};
   }
   if(p.family==='lubricantes'){
     const grade=String(p.spec).match(/^\d{1,2}W-\d{2}\b/)?.[0];
     if(!grade)return null;
     return {label:'¿Qué grado SAE indica tu manual?',choices:['0W-20','5W-30','5W-40','10W-40','15W-40'],
       compare:x=>x===grade?['parcial','Coincide la viscosidad. Aún hay que comprobar las normas y las aprobaciones.']:['revision','El aceite es '+grade+' y elegiste '+x+'. Comprueba si tu manual acepta ambos grados.']};
   }
   return null;
 }
 function reviewMR(p,v){
   const base=assessMR(p,v);
   return root?.SMManual?root.SMManual.combine({mr:p},v,family(p.name),base):base;
 }
 function assess(p,v){
   if(p?.mr)return reviewMR(p.mr,v);
   const state=assessCatalog(p,v);
   return state&&root?.SMManual?root.SMManual.combine(p,v,family(p.name),state):state;
 }
 // Qué se muestra cuando el cliente ya indicó su vehículo:
 //  'si'        la ficha confirma la pieza
 //  'confirmar' la ficha o el manual incluyen ese modelo y año, pero falta un dato (motor, versión…)
 //  'cuidado'   limpieza: no depende del modelo
 //  null        no se muestra (incompatible, fuera de años o sin ficha para ese vehículo)
 function group(p,v){
   const st=assess(p,v);
   if(!st)return null;
   if(st.kind==='ok')return 'si';
   if(st.level==='superficie')return 'cuidado';
   if(st.kind!=='warn'||st.level!=='parcial')return null;
   if(st.manual)return st.manual.match?'confirmar':null;
   if(p.mr)return (p.mr.applications||[]).some(a=>{const m=matchMR(a,v);return m&&!m.conflicts.length&&(m.inYears||!validYear(v.year))})?'confirmar':null;
   return (Array.isArray(p.applications)?p.applications:[]).some(r=>r?.verdict==='fits'&&match(r,v))?'confirmar':null;
 }
 // Nombres para buscar en las fichas: el del registro y, si no hay, sin la versión del final («ACCENT GL» → «accent»).
 function modelNames(v){
   const words=modelForSearch(v).split(' ').filter(Boolean);
   return words.map((_,i)=>words.slice(0,words.length-i).join(' '));
 }
 const api={assess,group,modelNames,family,question,reviewMR,matchMR,modelForSearch,compareEngine,fitDetails,alternative,partQuestion};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 if(root)root.SMCompat=api;
})(typeof window!=='undefined'?window:null);
