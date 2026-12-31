'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env={window:{}},read=f=>fs.readFileSync(path.join(__dirname,'..','..',f),'utf8');
for(const f of ['familias-mr.js','admin-mr.js'])vm.runInNewContext(read(f),env);
const parse=env.window.SMAdminMR.parse,groups=env.window.SMFamiliasMR;
const header='sku;nombre;familia;marca;detalle;marca_auto;modelo;desde;hasta\n';
const a='0000001;Filtro de aire;filtros;Marca de prueba;"Largo; 22 cm";Prueba;Modelo X;2010;2017';
const b=a.replace('Modelo X','Modelo Y');
const c='TEST-2;Bujía;encendido;Prueba;;;;;';
const rows=parse('\uFEFF'+header+[a,b,b,c].join('\r\n'));
assert.equal(rows.length,2);
assert.equal(rows[0].sku,'0000001');assert.equal(rows[0].applications.length,2);
assert.equal(rows[0].spec,'Largo; 22 cm');assert.equal(rows[1].applications.length,0);
assert.equal(parse((header+c).replaceAll(';',','))[0].name,'Bujía');
for(const value of [a.replace('2010','2019'),a.replace('2010',''),a.replace('filtros','xx'),a.replace('0000001','1'),a+'\n'+b.replace('aire','aceite'),a.replace('Modelo X',''),a+';columna']){
 assert.throws(()=>parse(header+value));
}
assert.equal(groups.length,16);assert.equal(JSON.parse(read('rubros-mr.json')).length,groups.length);
const ui=read('repuestos-mr.js'),html=read('tienda.html');
for(const [,id] of ui.matchAll(/\bel\('([a-zA-Z0-9]+)'\)/g))assert.ok(html.includes('id="'+id+'"'),id);
assert.ok(!/store_products|webpay|addToCart|\.plate\b/i.test(ui));
assert.ok(!/store_products|webpay/.test(read('admin-mr.js')));
for(const [,id] of read('admin-mr.js').matchAll(/\$\('(mr[a-zA-Z]+)'\)/g))assert.ok(read('administracion.html').includes('id="'+id+'"'),id);
console.log('CSV, códigos, aplicaciones, controles y separación del pago OK');
