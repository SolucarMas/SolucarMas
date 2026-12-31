'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..','..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const location={search:''};
const document={addEventListener(){},querySelector(){return null},querySelectorAll(){return []}};
const ctx={window:{},document,location,URLSearchParams,URL,console,Intl,AbortSignal,
  validCatalogItem:r=>r.price_clp>0,
  mapProduct:r=>({id:r.id,name:r.name,quoteOnly:false,price:r.price_clp})};
const parts=Array.from({length:904},(_,i)=>({sku:String(i).padStart(7,'0'),name:'Bujía',family:'encendido',brand:'prueba',applications:[]}));
const items=Array.from({length:20},(_,i)=>({id:'test-'+i,name:'Producto '+i,price_clp:1000}));
ctx.catalogRequest=async (route,q)=>{
 if(route==='rpc/sm_mr_search')return {total:parts.length,items:parts.slice(q.off,q.off+12)};
 if(route==='rpc/sm_catalog_fitment_v4')return {total:items.length,items:items.slice(q.p_offset,q.p_offset+48)};
 throw Error('Ruta inesperada');
};
for(const f of ['familias-mr.js','imagenes-mr.js','repuestos-mr.js','catalogo.js'])vm.runInNewContext(read(f),ctx,{filename:f});
const img=ctx.window.SMImagenMR;
for(const [,name] of read('imagenes-mr.js').matchAll(/^ "([^"]+)":\s*\[/gm)){
 const [file,idx]=img.lookup({name,spec:''});
 assert(fs.existsSync(path.join(root,file)),file);assert(idx>=0&&idx<16,name);
}
assert.equal(img.lookup({name:'Aceite',spec:'15W-40 · 200,0 L'})[1],0);
assert.notDeepEqual(img.lookup({name:'Ampolleta halógena',spec:'H1 · 12 V'}),img.lookup({name:'Ampolleta halógena',spec:'H11 · 12 V'}));
assert.notEqual(img.lookup({name:'Disco de freno'})[1],img.lookup({name:'Juego de pastillas de freno'})[1]);
assert.notDeepEqual(img.lookup({name:'Filtro de aceite'}),img.lookup({name:'Filtro de aire'}));
assert.notDeepEqual(img.lookup({name:'Aceite',spec:'5W-30 · 1,0 L'}),img.lookup({name:'Aceite',spec:'5W-30 · 5,0 L'}));
(async()=>{
 const rows=[];
 for(let page=0;page<76;page++){
   const r=await ctx.searchCatalog({offset:page*48});
   assert.equal(r.total,924);rows.push(...ctx.listings(r));
 }
 assert.equal(rows.length,924);
 assert.equal(new Set(rows.map(p=>p.id)).size,924);
 assert.equal(rows.slice(0,12).filter(p=>p.mr).length,6);
 assert.equal(rows.filter(p=>p.mr&&p.quoteOnly&&p.price===null).length,904);
 assert.equal(rows.filter(p=>!p.quoteOnly).length,20);
 location.search='?catalogo=compra';
 assert.equal((await ctx.searchCatalog({})).total,20);
 console.log('Portada, 924 fichas sin duplicados, compra directa e ilustraciones OK');
})().catch(e=>{console.error(e);process.exitCode=1});
