const assert=require('node:assert/strict');
const C=require('../../compatibilidad.js'),M=require('../../manuales.js');
const part={sku:'0033635',family:'frenos',name:'Juego de pastillas de freno',spec:'Delantero',applications:[['Chevrolet','SAIL 1400 LCU DOHC 16 VALV',2011,2017]]};
const car={brand:'Chevrolet',model:'Sail',year:2015,engine:'LCU 1,4'};
function check(update,expect,partData=part){
 const p={mr:partData,quoteOnly:true},r=C.assess(p,{...car,...update,plate:'PRUEBA'});
 assert.equal(r.level,expect,JSON.stringify([update,r]));
 assert(!JSON.stringify(r).includes('PRUEBA'));
}
check({},'verificada');check({year:2011},'verificada');check({year:2017},'verificada');
check({year:2018},'incompatible');check({year:0},'parcial');
check({engine:''},'parcial');check({engine:'1.4'},'parcial');check({enginePending:true},'parcial');
check({engine:'1.6'},'incompatible');check({engine:'LCU 1.6'},'incompatible');
check({brand:'Otra'},'desconocida');check({model:'SAIL SPORT'},'parcial');
check({model:'SAILR'},'desconocida');check({},'desconocida',{...part,applications:[]});
check({year:2019},'verificada',{...part,applications:[...part.applications,['Chevrolet','Sail 1400 LCU',2018,2020]]});
check({engine:'1.5 B15'},'verificada',{...part,applications:[...part.applications,['Chevrolet','Sail 1500 B15',2012,2017]]});
assert(!C.matchMR(['BYD','F3R 1500 473Q',2015,2020],{brand:'BYD',model:'F3',year:2015}));
assert(C.matchMR(['Mazda','CX5',2015,2020],{brand:'Mazda',model:'CX-5',year:2015}).exact);
const porter={name:'Kit de embrague',sku:'0007133',family:'embrague-y-transmision',applications:[['Hyundai','PORTER',2012,2016],['Hyundai','PORTER',2016,2019]]};
const v={brand:'Hyundai',model:'Porter',year:2018};
check(v,'verificada',porter);check({...v,model:'Porter II'},'parcial',porter);
check(v,'parcial',{...porter,name:'Batería',family:'baterias-para-auto'});
const ad={brand:'Hyundai',model:'Elantra AD',year:2018};
const sensor={name:'Sensor de rotación',sku:'0027547',family:'electricos',applications:[['Hyundai','ELANTRA 1600 GAMMA AD G4FG MPI DOHC 16 VALV CVVT',2017,2020]]};
assert.equal(C.modelForSearch(ad),'elantra');
assert.equal(C.modelForSearch({brand:'Mazda',model:'CX-5'}),'cx5');
check({...ad,engine:'1.6 AUT'},'parcial',sensor);
check({...ad,engine:'G4FG'},'verificada',sensor);
const fromPlate={...ad,engine:'',enginePending:true,version:'1.6 AUT'};
const spark={name:'Bujía',family:'encendido',sku:'9945185',applications:[['Hyundai','ELANTRA 2000 AD G4NA MPI DOHC 16 VALV CVVT',2016,2019]]};
check(fromPlate,'parcial',sensor);
check(fromPlate,'incompatible',spark);
assert.match(C.reviewMR(spark,fromPlate).hint,/1,6 L.*2,0 L/);
check({...fromPlate,version:'1,6 AUT'},'incompatible',spark);
check({...fromPlate,engine:'G4NA 2.0',enginePending:false},'parcial',spark);
check({...ad,engine:'2.0'},'incompatible',sensor);
check({...ad,model:'Elantra MD',engine:'G4FG'},'parcial',sensor);
const manual={status:'ready',model:'Elantra AD',edition:'AD',url:'https://mail.hyundai.cl/page/assets/pdf/manual/elantra.pdf',checked_at:'2026-12-31',specs:{light:{layout:'ad',page:672,high:['H7',55],low:['HB3',60,'D5S',25],shared:['D8S',25]}}};
const lamp={name:'Ampolleta halógena',family:'iluminacion',spec:'9005 · 12 V · 60 W',applications:[]};
const light=p=>M.evaluate({mr:p},ad,'light',C.reviewMR(p,ad),manual);
assert.equal(light(lamp).manual.question.compare('Baja A/B')[0],'parcial');
assert.equal(light(lamp).manual.question.compare('Alta A/B/C')[0],'incompatible');
assert.equal(light({...lamp,spec:'H4 · 12 V · 55 W'}).manual.question.compare('Alta A/B/C')[0],'incompatible');
assert.equal(light({...lamp,spec:'9005 · 12 V · 65 W'}).manual.question.compare('Baja A/B')[0],'incompatible');
assert.equal(light({...lamp,name:'Ampolleta LED'}).manual.question.compare('Baja A/B')[0],'revision');
assert.equal(light({...lamp,spec:'H4 · 12 V · 55 W'}).level,'incompatible');
assert.equal(C.reviewMR(lamp,null).kind,'neutral');
console.log('Compatibilidad MR, datos parciales, variantes de motor y posiciones del manual OK');

const specs=C.reviewMR(sensor,fromPlate);
assert.deepEqual(specs.engines,['G4FG']);
assert(C.fitDetails(specs,fromPlate).some(row=>row[1]==='G4FG'&&row[2]==='warn'));
assert.equal(C.compareEngine(sensor,fromPlate,'G4FG').state.level,'verificada');
assert.equal(C.compareEngine(sensor,fromPlate,'g4fg').vehicle.version,'1.6 AUT');
for(const input of ['','G4','G4NA','12345678','*','G4FG123456','<script>'])assert(C.compareEngine(sensor,fromPlate,input).error);
assert.equal(C.reviewMR(sensor,{...ad,engine:'G4NA'}).level,'revision');
assert.equal(C.reviewMR(sensor,{...ad,model:'Hyundai Elantra AD 1.6 AUT',engine:'G4FG'}).level,'verificada');
assert.equal(C.reviewMR(sensor,{...ad,model:'Elantra GT'}).level,'parcial');
assert.equal(C.reviewMR(sensor,{brand:'BYD',model:'F3',year:2018}).text,'Sin ficha para tu modelo');
assert.equal(C.reviewMR(sensor,{...fromPlate,version:'2,0 AUT'}).kind,'bad');
const other={...part,sku:'OTRA000'};
assert.equal(C.alternative(part,other,car).kind,'ok');
assert.equal(C.alternative(part,{...other,spec:'Trasero'},car),null);
assert.equal(C.alternative(part,{...other,name:'Disco de freno'},car),null);
assert.equal(C.alternative(part,part,car),null);
assert.equal(C.alternative(part,other,{...car,year:2024}),null);
assert.equal(C.alternative(part,other,ad),null);
console.log('Comparación de motor, modelo, lado y alternativas OK');

assert.equal(C.partQuestion(lamp).compare('H7')[0],'incompatible');
assert.equal(C.partQuestion(lamp).compare('HB3 / 9005')[0],'parcial');
assert.equal(C.partQuestion({family:'lubricantes',spec:'5W-30 · 1 L'}).compare('5W-30')[0],'parcial');

// Qué se muestra cuando el cliente ya indicó su vehículo.
const shown=(mr,vehicle)=>C.group({mr,quoteOnly:true,name:mr.name},vehicle);
assert.equal(shown(part,car),'si');
assert.equal(shown(part,{...car,engine:''}),'confirmar');
assert.equal(shown(part,{...car,year:2018}),null);            // fuera de los años de la ficha
assert.equal(shown(part,{...car,engine:'1.6'}),null);         // otra cilindrada
assert.equal(shown(part,{...car,brand:'Otra'}),null);         // sin ficha
assert.equal(shown({...part,applications:[]},car),null);
assert.equal(shown(part,{...car,model:'SAIL SPORT',year:2018}),null);
assert.equal(shown(sensor,{...ad,engine:'G4NA'}),null);       // otro código de motor
assert.equal(C.group({id:'jet-shampoo-automotriz',name:'Shampoo automotriz JET',category:'Limpieza'},car),'cuidado');
assert.equal(C.group({id:'consulta-0001',name:'Otro',quoteOnly:true},car),null);
const sheet={id:'pads',name:'Pastillas de freno delanteras',category:'Frenos',applications:[{verdict:'fits',brand:'Chevrolet',model:'Sail',year_from:2011,year_to:2017,engine:'1.4',version:'*',source:'Ficha de prueba'}]};
assert.equal(C.group(sheet,{...car,engine:'1.4'}),'si');
assert.equal(C.group(sheet,{...car,engine:''}),'confirmar');
assert.equal(C.group({...sheet,applications:[{...sheet.applications[0],verdict:'excluded'}]},{...car,engine:''}),null);
assert.equal(C.group({...sheet,applications:[]},car),null);
assert.deepEqual(C.modelNames({brand:'Hyundai',model:'ACCENT GL'}),['accent gl','accent']);
console.log('Selección de productos por vehículo OK');
