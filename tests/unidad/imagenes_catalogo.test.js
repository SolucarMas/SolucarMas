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
const items=Array.from({length:12},(_,i)=>({id:'test-'+i,name:'Producto '+i,price_clp:1000}));
ctx.catalogRequest=async (route,q)=>{
 if(route==='rpc/sm_mr_search')return {total:parts.length,items:parts.slice(q.off,q.off+12)};
 if(route==='rpc/sm_catalog_fitment_v4')return {total:items.length,items:items.slice(q.p_offset,q.p_offset+48)};
 throw Error('Ruta inesperada');
};
for(const f of ['familias-mr.js','imagenes-mr.js','repuestos-mr.js','catalogo.js'])vm.runInNewContext(read(f),ctx,{filename:f});
const img=ctx.window.SMImagenMR;
assert.equal(img.urls('0033635')[1],'https://imagenes.mundorepuestos.com:9091/FOTOGRAFIAS_B2C/producto/200webp/0033635B.webp?3');
assert.equal(img.urls('../test').length,0);
assert.equal(img.urls('000453S').length,4);
assert.equal(new Set(parts.map(row=>img.urls(row.sku)[0])).size,904);
document.createElement=()=>({append(c){this.child=c},classList:{add(){}},setAttribute(k,v){this[k]=v}});
const note={},one=img.image(parts[0],{note});
assert.equal(one.child.referrerPolicy,'no-referrer');
assert.equal(one.child.loading,'lazy');
one.child.onerror();
assert(one.child.src.includes('0000000B.webp'));one.child.naturalWidth=one.child.naturalHeight=300;
one.child.onload();assert.equal(note.textContent,undefined);
assert.equal(one['data-tono'],'0');
const data=fs.readFileSync(path.join(root,'tono-repuestos.png'));
assert.equal(data.readUInt32BE(16),1489);
assert.equal(data.readUInt32BE(20),1490);
for(const [width,height] of [[1489,1490],[1490,1490],[1491,1490],[1490,1489],[1490,1491]]){
 const wrap=img.image(parts[2]);
 Object.assign(wrap.child,{naturalWidth:width,naturalHeight:height});
 wrap.child.onload();assert.equal(wrap['data-tono'],'1');
}
assert.match(read('repuestos-mr.css'),/mix-blend-mode:color-burn/);
assert(!read('imagenes-mr.js').includes('getImageData'));
const empty=img.image(parts[1],{note});
for(let i=0;i<4;i++)empty.child.onerror();
assert.equal(empty.textContent,'Foto por confirmar');assert.equal(note.textContent,undefined);
for(const file of ['catalogo.js','repuestos-mr.js','tienda.html','index.html'])assert.doesNotMatch(read(file),/celda-nota|productDetailNote|Ilustración IA|Imagen referencial/);
(async()=>{
 const rows=[];
 for(let page=0;page<76;page++){
   const r=await ctx.searchCatalog({offset:page*48});
   assert.equal(r.total,916);rows.push(...ctx.listings(r));
 }
 assert.equal(rows.length,916);
 assert.equal(new Set(rows.map(p=>p.id)).size,916);
 assert.equal(rows.slice(0,12).filter(p=>p.mr).length,6);
 assert.equal(rows.filter(p=>p.mr&&p.quoteOnly&&p.price===null).length,904);
 assert.equal(rows.filter(p=>!p.quoteOnly).length,12);
 location.search='?catalogo=compra';
 assert.equal((await ctx.searchCatalog({})).total,12);
 console.log('Portada, 916 fichas sin duplicados, compra directa y fotos por SKU OK');
})().catch(e=>{console.error(e);process.exitCode=1});
