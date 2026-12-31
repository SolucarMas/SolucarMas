// Las consultas sólo admiten un identificador público de modelo y el año.
// La clave pública se valida aquí. Ningún parámetro del cliente se usa como URL.
import { getDocumentProxy } from 'npm:unpdf@1.4.0';
const api=Deno.env.get('SUPABASE_URL')+'/rest/v1/';
const secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const dbHeaders={apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json'};
const allowed=['https://solucarmas.cl','https://www.solucarmas.cl'];
const mazdaIndex='https://www.mazda.cl/manuales-de-propiedad/';
const hyundaiURL='https://mail.hyundai.cl/page/assets/pdf/manual/elantra.pdf';
const mzPDF=(url:string)=>/^https:\/\/www\.mazda\.cl\/media\/[a-z0-9_-]+\/[a-z0-9_-]+\.pdf$/i.test(url);
type Cached = Record<string,any>;
class InProgress extends Error{}
async function db(path:string,method='GET',data?:unknown){
 const r=await fetch(api+path,{method,headers:dbHeaders,body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(4500)});
 if(!r.ok)throw Error('db');
 return r.status===204?null:r.json();
}
async function cached(key:string,loader:()=>Promise<Cached>,days=30){
 if(!/^[a-z0-9_-]{2,120}$/.test(key))throw Error('key');
 const path='sm_manual_cache?source_id=eq.'+key;
 const read=async()=> (await db(path+'&select=result,expires_at,enabled'))[0];
 let row=await read();
 const fresh=()=>row&&Date.parse(row.expires_at)>Date.now();
 if(row?.enabled===false)return {status:'unavailable'};
 if(fresh())return row.result;
 if(!await db('rpc/sm_claim_manual','POST',{p_key:key})){
   row=await read();if(fresh()&&row.enabled)return row.result;
   throw new InProgress();
 }
 let result:Cached;
 try{result=await loader()}
 catch{result={status:'unavailable'}}
 const checked_at=new Date().toISOString();
 const ttl=result.status==='unavailable'?900000:days*86400000;
 const expires_at=new Date(Date.now()+ttl).toISOString();
 await db(path+'&enabled=eq.true','PATCH',{result:{...result,checked_at},checked_at,expires_at,lease_until:checked_at});
 return {...result,checked_at};
}
async function discover(){
 const html=await (await fetch('https://www.mazda.cl/manuales-de-propiedad/',{redirect:'error',signal:AbortSignal.timeout(6500)})).text();
 const list=[];
 let model='',years='';
 const clean=(s:string)=>s.replace(/<[^>]*>/g,' ').replace(/&nbsp;|\s+/g,' ').trim().toUpperCase();
 for(const [,h2,h3,url] of html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>|<h3\b[^>]*>([\s\S]*?)<\/h3>|href=["']([^"']+\.pdf)["']/gi)){
  if(h2){model=clean(h2);years=''}
  if(h3)years=clean(h3);
  if(url&&/^MAZDA (?:[236]|CX-[0-9]+|MX-5)$/.test(model)&&/^MODELO [0-9]{4}/.test(years)){
    const u=new URL(url,'https://www.mazda.cl');
    if(u.origin==='https://www.mazda.cl'&&/^\/media\/[a-zA-Z0-9_/-]+\.pdf$/.test(u.pathname))list.push({model,years,url:u.href});
    years='';
  }
 }
 return list;
}
// Comparación estructural de tablas. Nunca asociar dos códigos por proximidad en texto libre.
function lamps(line:string,mazda:boolean){
 if(!mazda){
   const a=line.match(/\bFaro Cortas Tipo A, B (HB3) (60) Tipo C (D5S) (25) Largas Tipo A, B, C (H7) (55) Cortas\/Largas Tipo D (D8S) (25) Luz de intermitente\b/);
   if(a&&line.includes('VATIOS DE LAS BOMBILLAS')&&line.includes('8-3'))
     return {layout:'ad',low:[a[1],+a[2],a[3],+a[4]],high:[a[5],+a[6]],shared:[a[7],+a[8]]};
   return null;
 }
 if(!/\bBombillas\b/i.test(line)||!/Bombilla\b/.test(line)||/[.·]{5}/.test(line))return null;
 // Para LED se exige que la fila de faros no ofrezca otra tecnología.
 const f=line.match(/\bFaros (?:Luz de carretera\/\s*cruce )?LED\b([\s\S]{0,180}?)(?=Luces de (?:conducci.n|marcha diurna|posici.n)|Intermitentes delanteros)/i);
 if(f&&!/hal.gen|xen.n|descarga|\b(?:HB?|D|HIR)\d+[A-Z]?\b/i.test(f[1])&&!/Faros hal.gen/i.test(line))
    return {layout:'led'};
 const h=line.match(/Faros halógenos Luces de carretera Sin luces de marcha diurna (60) (HB3) \(9005\) Con luces de marcha diurna (55\/15) (?:\*2 )?(H15) \(.{1,3}\) Luces de cruce (55) (H11|H7)\b/i);
 if(h)return {layout:'halogen',high:[h[2],+h[1],h[4],h[3]],low:[h[6],+h[5]]};
 return null;
}
async function extract(url:string,model:string,edition:string,mazda:boolean):Promise<Cached>{
 if(mazda?!mzPDF(url):url!==hyundaiURL)throw Error('domain');
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok||!r.headers.get('content-type')?.includes('pdf')||!r.body||+(r.headers.get('content-length')||0)>48e6)throw Error('source');
 // Buffer único. Evitar acumular simultáneamente copias del PDF en los streams del worker.
 const data=new Uint8Array(await r.arrayBuffer());
 if(data.byteLength>48e6||new TextDecoder().decode(data.subarray(0,5))!=='%PDF-')throw Error('format');
 const doc=await getDocumentProxy(data,{isEvalSupported:false,disableFontFace:true});
 const specs:Cached={};
 try{
  if(doc.numPages<70||doc.numPages>1600)throw Error('length');
  const meta=await doc.getMetadata();
  const title=String((meta.info as any)?.Title||'');
  if(!mazda&&(!/^AD Gen Spain/i.test(title)||doc.numPages!==682))throw Error('edition');
  const named=title.match(/Mazda\s*(CX-?\d+|MX-?\d+|[236])\b/i);
  if(mazda&&named&&named[1].replace('-','').toUpperCase()!==model.slice(6).replace('-',''))throw Error('model');
  // Leer sólo las páginas técnicas. No conservar el texto ni el PDF.
  const numbers=mazda?Array.from({length:39},(_,i)=>doc.numPages-i):[672,677,679];
  for(const pageNo of numbers){
   const page=await doc.getPage(pageNo);
   const {items}=await page.getTextContent();
   const line=items.map((x:any)=>x.str||'').join(' ').normalize('NFC').replace(/\s+/g,' ').trim();
   page.cleanup();
   const lights=lamps(line,mazda);
   if(lights){
     if(specs.light)throw Error('ambiguous');
     specs.light={page:pageNo,...lights};
   }
   if(/[.·]{6}/.test(line))continue;
   if(mazda&&/Refrigerante (?:del motor )?(?:\*\d+ )?Tipo FL-22\b/i.test(line))specs.coolant={page:pageNo,code:'FL-22'};
   if(!mazda&&pageNo===677&&/refrigerante de etilenglicol para el radiador de aluminio/i.test(line))specs.coolant={page:pageNo,code:'EG'};
   // Sólo detectar si aparece el grado. El aceite exige motor, clima y normas adicionales.
   if((!mazda&&pageNo===679&&line.includes('viscosidad SAE'))||
      (mazda&&/Aceite (?:de |del )?motor/i.test(line)&&/API |ACEA /.test(line))){
     for(const grade of ['5W-30','15W-40']){
       if(new RegExp('\\b'+grade+'\\b').test(line))specs[grade]={page:pageNo,grade};
     }
   }
   if(mazda&&specs.light&&specs.coolant&&specs['5W-30'])break;
  }
 }finally{await doc.destroy()}
 if(!mazda&&specs.light?.layout!=='ad')throw Error('signature');
 return {status:'ready',model,edition,url,manufacturer:mazda?'Mazda Chile':'Hyundai Chile',specs};
}
async function analyze(id:string,year:number):Promise<Cached>{
 if(id==='hy-elantra'){
   if(year<2017||year>2018)return {status:'missing'};
   return cached('hy_elantra_ad_v1',()=>extract(hyundaiURL,'Elantra AD','Edición 2016 · serie AD',false));
 }
 if(!/^mz-(?:2|3|6|cx-3|cx-30|cx-5|cx-60|cx-9|cx-90|mx-5)$/.test(id))return {status:'missing'};
 const index=await cached('mazda_cl_index_v1',async()=>{
   const list=await discover();
   if(!list.length||list.length>120)throw Error('index');
   return {status:'index',list};
 },7);
 if(!index.list)return {status:'unavailable'};
 const model='MAZDA '+id.slice(3).toUpperCase();
 const matches=index.list.filter((s:any)=>{
   if(s.model!==model||!mzPDF(s.url))return false;
   const m=s.years.match(/^MODELO (20\d\d)(?:\s*-\s*(20\d\d)| (EN ADELANTE))?$/);
   return m&&year>=+m[1]&&year<=(m[3]?new Date().getFullYear()+1:+(m[2]||m[1]));
 });
 // Si dos ediciones cubren el mismo año o dos modelos comparten un enlace dudoso no se elige por azar.
 if(matches.length!==1||index.list.some((s:any)=>s.model!==model&&s.url===matches[0].url))return {status:'missing',index:mazdaIndex};
 const {url,years}=matches[0];
 const key='mz_v1_'+id+'_'+url.split('/')[4].toLowerCase()+'_'+years.replace(/\D/g,'');
 return cached(key,()=>extract(url,model,years.toLowerCase(),true));
}
Deno.serve(async(req)=>{
 const origin=req.headers.get('Origin');
 const headers={'Access-Control-Allow-Origin':allowed.includes(origin||'')?origin!:allowed[0],'Vary':'Origin',
 'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type, apikey','Cache-Control':'no-store'};
 const send=(data:unknown,status=200)=>Response.json(data,{headers,status});
 if(origin&&!allowed.includes(origin))return send({},403);
 if(req.method==='OPTIONS')return new Response(null,{headers,status:204});
 if(req.method!=='POST')return send({},405);
 const key=req.headers.get('apikey');
 if(!key||!Object.values(JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')||'{}')).includes(key))return send({},401);
 if(!req.headers.get('content-type')?.startsWith('application/json')||+(req.headers.get('content-length')||0)>160)return send({},400);
 const input=await req.json().catch(()=>null);
 if(!input||Object.keys(input).some(k=>k!=='id'&&k!=='year')||typeof input.id!=='string'||input.id.length>24||
   !Number.isInteger(input.year)||input.year<1950||input.year>new Date().getFullYear()+1)return send({},400);
 try{return send(await analyze(input.id,input.year))}
 catch(e){return e instanceof InProgress?send({status:'pending'},202):send({status:'unavailable'},503)}
});
