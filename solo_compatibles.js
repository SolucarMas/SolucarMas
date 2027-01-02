// Con patente identificada se muestran solo los productos que las fichas relacionan con el vehículo.
// Supabase, AutoRiesgo y el lector de manuales están SIMULADOS. Ejecutar: node solo_compatibles.js [carpeta-capturas]
let chromium;try{({chromium}=require('playwright'))}catch{({chromium}=require('playwright-core'))}
const http=require('http'),fs=require('fs'),path=require('path'),root=path.join(__dirname,'../..'),shots=process.argv[2];
let fails=0;const check=(name,ok,extra='')=>{console.log((ok?'PASS: ':'FAIL: ')+name+(ok||!extra?'':' — '+extra));if(!ok)fails++};
const AD='ELANTRA 1600 GAMMA AD G4FG MPI DOHC 16 VALV CVVT';
const part=(sku,name,brand,spec,family,...applications)=>({sku,name,brand,spec,family,applications});
const PARTS=[
 part('P018472','Filtro de aceite','MOBIS','W811/80','filtros',['Hyundai',AD,2015,2020]),
 part('KU0004P','Juego de pastillas de freno','STP','Trasero','frenos',['Hyundai',AD,2017,2018]),
 part('0027547','Sensor de rotación','APK','','electricos',['Hyundai',AD,2017,2020]),
 part('9945185','Bujía','MOBIS','SILZKR7B-11','encendido',['Hyundai','ELANTRA 2000 AD G4NA MPI DOHC 16 VALV CVVT',2016,2019]),
 part('0021625','Aceite','MANDO','5W-30 · 1,0 L','lubricantes'),part('0021700','Aceite','MANDO','15W-40 · 1,0 L','lubricantes'),
 part('0012459','Ampolleta halógena','HELLA','H27 · 12 V · 27 W','iluminacion',['Chevrolet','SPARK GT',2010,2017]),
 part('0016710','Neblinero','FABRICAS CHINAS','Lado izquierdo','iluminacion',['Chevrolet','SPARK GT',2010,2016]),
 part('8701590','Relé de luces','KOREA','','electricos',['Chevrolet','SPARK GT',2010,2017]),
 part('7000001','Kit de embrague','SECO','2 piezas','embrague-y-transmision',['Hyundai','ACCENT',2006,2011]),
 ...Array.from({length:26},(_,i)=>part('90000'+(10+i),'Amortiguador','MANDO','Trasero','suspension-y-direccion',['Toyota','AURIS',2010,2014]))];
const own=(id,name)=>({id,name,category:'Limpieza',price_clp:8500,details:'Uso automotriz',image_path:null,quote_only:false,active:true,applications:[]});
const OWN=[own('jet-shampoo-automotriz','Shampoo automotriz JET'),own('jet-cera-liquida-5l','Cera líquida JET · 5 L')];
const norm=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const CARS={FFFF78:['HYUNDAI','ELANTRA AD','2018','','1.6 AUT'],BBBB12:['CHEVROLET','SPARK GT','2015','1.2',''],CCCC34:['TOYOTA','YARIS','2015','1.5',''],DDDD56:['HYUNDAI','ACCENT GL','2008','1.5','']};
const MANUAL={status:'ready',manufacturer:'Hyundai',model:'Elantra AD',edition:'AD',url:'https://mail.hyundai.cl/page/assets/pdf/manual/elantra.pdf',checked_at:'2026-12-31',specs:{'5W-30':{grade:'5W-30',page:8}}};
const STUB=`window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),getUser:async()=>({data:{user:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from:()=>({})})}`;
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
const server=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(new URL(q.url,'http://x').pathname).replace(/\/$/,'/index.html'));fs.readFile(f,(e,d)=>{r.writeHead(e?404:200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});r.end(e?'':d)})});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch(),errors=[];
 async function open(viewport={width:1366,height:900},opts={}){
   const ctx=await b.newContext({viewport,reducedMotion:'reduce',...opts}),state={failMR:false};
   await ctx.route('**/*',async r=>{
     const u=r.request().url();if(u.startsWith(base))return r.continue();
     const body=()=>JSON.parse(r.request().postData()||'{}');
     if(u.includes('cdn.jsdelivr.net'))return r.fulfill({body:STUB,contentType:'application/javascript'});
     if(u.includes('/vehiculo-patente')){const c=CARS[body().patente];return c?r.fulfill({json:{ok:true,vehiculo:{marca:c[0],modelo:c[1],anio:c[2],motor:c[3],version:c[4]}}}):r.fulfill({status:404,json:{ok:false,error:'sin datos'}})}
     if(u.includes('/manuales-vehiculo'))return r.fulfill({json:MANUAL});
     if(u.includes('sm_categories_public_v2'))return r.fulfill({json:['Limpieza']});
     if(u.includes('sm_catalog_fitment_v4')){const p=body(),w=norm(p.p_query),items=OWN.filter(x=>norm(x.name).includes(w)&&(!p.p_category||p.p_category===x.category)&&!p.p_brand);return r.fulfill({json:{items:items.slice(p.p_offset,p.p_offset+48),total:items.length}})}
     if(u.includes('sm_mr_search')){
       if(state.failMR)return r.abort();
       const p=body(),hits=PARTS.filter(x=>(!p.f||x.family===p.f)&&norm(p.q).split(' ').every(w=>norm([x.sku,x.name,x.brand,x.spec,x.family].join(' ')).includes(w))&&(!p.make&&!p.model||x.applications.some(a=>norm(a[0])===norm(p.make)&&(' '+norm(a[1])+' ').includes(' '+norm(p.model)+' ')&&(!p.yr||p.yr>=a[2]&&p.yr<=a[3]))));
       return r.fulfill({json:{total:hits.length,items:hits.slice(p.off||0,(p.off||0)+12)}});
     }
     if(u.includes('store_products')){const m=u.match(/in\.\(([^)]*)/);return r.fulfill({json:m?OWN.filter(x=>decodeURIComponent(m[1]).split(',').includes(x.id)):OWN})}
     return r.abort();
   });
   const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));return {ctx,p,state};
 }
 const names=(p,sel='#productsGrid')=>p.$$eval(sel+' .celda:not(.celda-espera) .celda-nombre',l=>l.map(x=>x.textContent));
 const settled=(p,sel='#productsGrid')=>p.waitForFunction(s=>{const g=document.querySelector(s);return g&&g.getAttribute('aria-busy')==='false'&&!g.querySelector('.celda-espera')},sel).then(()=>p.waitForTimeout(250));
 const shot=async(p,n)=>{if(shots)await p.screenshot({path:path.join(shots,n+'.png')})};

 { // Sin vehículo: el catálogo completo, como siempre. Al identificar la patente, solo lo compatible.
   const {ctx,p}=await open();await p.goto(base+'/tienda.html');await settled(p);
   check('sin patente se ve todo el catálogo',/^38 /.test(await p.textContent('#catalogCount')),await p.textContent('#catalogCount'));
   await p.fill('#barraPatente','FFFF78');await p.click('.patente-mini button');
   await p.waitForFunction(()=>/para tu veh/.test(document.querySelector('#catalogCount').textContent));await settled(p);
   let n=await names(p);
   check('la patente deja solo las piezas del modelo y limpieza',n.join()==='Filtro de aceite,Juego de pastillas de freno,Sensor de rotación,Aceite,Shampoo automotriz JET,Cera líquida JET · 5 L',n.join());
   check('no aparece ninguna pieza incompatible ni sin ficha',!/Sin ficha|No compatible/.test(await p.textContent('#productsGrid')));
   check('el menú solo ofrece categorías con resultados',!(await p.$$eval('#productFilters button:not([hidden])',l=>l.map(x=>x.textContent))).includes('Suspensión y dirección'));
   await shot(p,'tienda-por-confirmar');
   await p.click('.grupo-motor button:has-text("Sí, es G4FG")');await p.waitForFunction(()=>/Compatibles con tu/.test(document.querySelector('#productsGrid').textContent));
   check('al indicar el motor pasan a compatibles',(await p.$$eval('#productsGrid .mr-more[data-kind=ok]',l=>l.length))===3);
   await shot(p,'tienda-compatibles');
   await p.fill('#storeSearch','pastillas');await p.waitForTimeout(500);await settled(p);
   check('la búsqueda respeta el vehículo',(await names(p)).join()==='Juego de pastillas de freno',(await names(p)).join());
   await p.fill('#storeSearch','amortiguador');await p.waitForTimeout(500);await settled(p);
   check('si no hay pieza compatible lo dice y ofrece cotizar',/Aún no tenemos «amortiguador» con ficha para tu HYUNDAI ELANTRA AD 2018/.test(await p.textContent('#productsGrid'))&&!(await names(p)).length);
   await p.fill('#storeSearch','');await p.waitForTimeout(500);await settled(p);
   await p.click('#fitOverview >> text=Ver todo el catálogo');await p.waitForTimeout(200);await settled(p);
   check('«Ver todo el catálogo» vuelve a mostrar todo',/^38 /.test(await p.textContent('#catalogCount'))&&!(await p.isChecked('#fitOnly')));
   await p.reload();await settled(p);check('la elección se mantiene al recargar',/^38 /.test(await p.textContent('#catalogCount')));
   await p.click('label.solo-ficha');await p.waitForTimeout(200);await settled(p);
   check('la casilla vuelve a lo compatible',/^4 repuestos/.test(await p.textContent('#catalogCount')),await p.textContent('#catalogCount'));
   await p.goto(base+'/tienda.html?producto=jet-cera-liquida-5l');await p.waitForSelector('#productDetail[open]');check('un enlace a un producto abre su ficha',true);
   await p.goto(base+'/tienda.html?catalogo=repuestos');await settled(p,'#mrGrid');
   n=await names(p,'#mrGrid');check('«Repuestos a pedido» también filtra por vehículo',n.length===4&&!n.includes('Amortiguador'),n.join());
   await p.click('#mrMatches');await p.waitForTimeout(200);await settled(p,'#mrGrid');check('y permite ver todas las referencias',/de 36 referencias/.test(await p.textContent('#mrStatus')),await p.textContent('#mrStatus'));
   await ctx.close();
 }
 { // Portada, buscador de la cabecera y páginas por sistema.
   const {ctx,p}=await open();await p.goto(base+'/index.html');await settled(p,'#homeFeatured');
   await p.fill('#heroPlate','BBBB12');await p.click('#heroPlateForm button[type=submit]');
   await p.waitForFunction(()=>/para tu veh/.test(document.querySelector('#homeCount').textContent));await settled(p,'#homeFeatured');
   let n=await names(p,'#homeFeatured');check('la portada cambia al poner la patente',n.slice(0,3).sort().join()==='Ampolleta halógena,Neblinero,Relé de luces'&&!n.includes('Amortiguador'),n.join());
   await p.evaluate(()=>document.querySelector('#catalogo').scrollIntoView());await shot(p,'portada');
   await p.fill('#siteSearch','amortiguador');await p.waitForTimeout(600);
   check('el buscador no sugiere piezas incompatibles',!/MANDO/.test(await p.textContent('#siteSearchSuggest')),await p.textContent('#siteSearchSuggest'));
   await p.goto(base+'/repuestos-suspension-y-direccion.html');await settled(p,'#sistemaProductos');
   check('las páginas por sistema filtran por vehículo',!(await names(p,'#sistemaProductos')).length&&/Aún no tenemos/.test(await p.textContent('#sistemaProductos')));
   await ctx.close();
 }
 { // Casos límite: sin fichas, versión al final del modelo, patente sin datos y proveedor caído.
   const car=(p,c)=>p.addInitScript(v=>{if(!localStorage.getItem('solucar-vehiculo-v1'))localStorage.setItem('solucar-vehiculo-v1',JSON.stringify(v))},c);
   let t=await open();await car(t.p,{plate:'CCCC34',brand:'TOYOTA',model:'YARIS',year:2015,engine:'1.5'});await t.p.goto(base+'/tienda.html?vehiculo=1');await settled(t.p);
   check('sin fichas: aviso y solo limpieza',/Aún no tenemos repuestos con ficha para tu TOYOTA YARIS 2015/.test(await t.p.textContent('#productsGrid'))&&(await names(t.p)).length===2);await shot(t.p,'tienda-sin-fichas');await t.ctx.close();
   t=await open();await car(t.p,{plate:'DDDD56',brand:'HYUNDAI',model:'ACCENT GL',year:2008,engine:'1.5'});await t.p.goto(base+'/tienda.html');await settled(t.p);
   check('«ACCENT GL» encuentra la ficha ACCENT, por confirmar',(await names(t.p))[0]==='Kit de embrague'&&/falta confirmar/.test(await t.p.textContent('#productsGrid')));await t.ctx.close();
   t=await open();await car(t.p,{plate:'ZZZZ99'});await t.p.goto(base+'/tienda.html');await settled(t.p);
   check('patente sin datos: pide marca y modelo',/Falta la marca y el modelo/.test(await t.p.textContent('#fitOverview')));await t.ctx.close();
   t=await open();t.state.failMR=true;await car(t.p,{plate:'FFFF78',brand:'HYUNDAI',model:'ELANTRA AD',year:2018});await t.p.goto(base+'/tienda.html');await settled(t.p);
   check('si falla el proveedor lo avisa y permite reintentar',/No pudimos cargar los repuestos a pedido/.test(await t.p.textContent('#searchNotice'))&&(await names(t.p)).length===2);
   t.state.failMR=false;await t.p.click('#searchNotice button');await t.p.waitForTimeout(200);await settled(t.p);check('el reintento trae los repuestos',(await names(t.p)).includes('Filtro de aceite'));await t.ctx.close();
 }
 { // Teléfono
   const {ctx,p}=await open({width:390,height:844},{deviceScaleFactor:2,isMobile:true,hasTouch:true});
   await p.addInitScript(()=>localStorage.setItem('solucar-vehiculo-v1',JSON.stringify({plate:'FFFF78',brand:'HYUNDAI',model:'ELANTRA AD',year:2018,version:'1.6 AUT',enginePending:true})));
   for(const [url,sel,n] of [['/tienda.html','#productsGrid','telefono-tienda'],['/index.html','#homeFeatured','telefono-portada'],['/tienda.html?catalogo=repuestos','#mrGrid','telefono-pedido']]){
     await p.goto(base+url);await settled(p,sel);check('teléfono sin desborde: '+url,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
     if(n!=='telefono-tienda')await p.evaluate(s=>document.querySelector(s).scrollIntoView(),sel==='#mrGrid'?'#mrResults':'#catalogo');await shot(p,n);
   }
   await ctx.close();
 }
 check('sin errores de JavaScript',!errors.length,errors.join(' | '));
 await b.close();server.close();console.log(fails?fails+' fallos':'Todo correcto');process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
