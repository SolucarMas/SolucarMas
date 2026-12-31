/* Fotografías de la ficha de Mundo Repuestos. Conservar el SKU, incluidos los ceros.
   Al proveedor de fotos sólo se le pide la vista del artículo. */
'use strict';
window.SMImagenMR=(()=>{
 const source='https://imagenes.mundorepuestos.com:9091/FOTOGRAFIAS_B2C/producto/200webp/';
 const views=['A','B','C','D'];
 const urls=sku=>/^[0-9A-Z]{7}$/.test(String(sku))?views.map(k=>source+sku+k+'.webp?3'):[];
 const preferred=new Map();
 // Formato cuadrado del servidor B2C. Si cambia el tamaño, no aplicar la
 // corrección de otro formato sobre la pieza.
 const format=img=>Math.abs(img.naturalHeight-1490)<=1&&Math.abs(img.naturalWidth-1490)<=1?'1':'0';
 function image(p,{gallery=false}={}){
   const wrap=document.createElement('span');wrap.className='mr-swatch';
   const sources=urls(p.sku),first=preferred.get(p.sku);
   if(sources.includes(first))sources.unshift(...sources.splice(sources.indexOf(first),1));
   const label=p.name+' · '+p.brand+' · MR '+p.sku;
   const missing=()=>{
     wrap.classList.add('mr-missing');wrap.textContent='Foto por confirmar';
     wrap.setAttribute('aria-label','Foto pendiente de '+label);
   };
   if(!sources.length){missing();return wrap}
   const img=document.createElement('img');
   img.className='mr-original';img.alt=label;img.referrerPolicy='no-referrer';
   img.loading=gallery?'eager':'lazy';img.decoding='async';
   wrap.append(img);
   const failed=()=>{
     if(sources.length)img.src=sources.shift();
     else{preferred.delete(p.sku);missing()}
   };
   img.onerror=failed;
   img.onload=()=>{
     if(img.naturalWidth<45||img.naturalHeight<45){failed();return}
     img.onload=null;img.onerror=null;
     wrap.setAttribute('data-tono',format(img));
     preferred.set(p.sku,img.src);
     if(!gallery||!sources.length||!wrap.isConnected)return;
     const strip=document.createElement('div');strip.className='mr-views';
     strip.setAttribute('role','group');strip.setAttribute('aria-label','Otras vistas de la misma pieza');
     function add(photo,tone=format(photo)){
       const frame=document.createElement('span');frame.className='mr-thumb';frame.setAttribute('data-tono',tone);
       const btn=document.createElement('button');btn.type='button';
       btn.setAttribute('aria-label','Foto '+(strip.children.length+1)+' de '+label);
       btn.setAttribute('aria-pressed',String(!strip.children.length));
       btn.addEventListener('click',()=>{
         for(const b of strip.children)b.setAttribute('aria-pressed',String(btn===b));
         wrap.setAttribute('data-tono',tone);img.src=photo.src;
       });
       photo.alt='';frame.append(photo);btn.append(frame);strip.append(btn);
     }
     add(img.cloneNode(),format(img));
     wrap.parentElement.after(strip);
     for(const src of sources){
       const alt=document.createElement('img');alt.referrerPolicy='no-referrer';alt.decoding='async';
       alt.onload=()=>{if(alt.naturalWidth>=45&&alt.naturalHeight>=45&&strip.isConnected)add(alt)};
       alt.src=src;
     }
   };
   img.src=sources.shift();
   return wrap;
 }
 return {image,urls};
})();
