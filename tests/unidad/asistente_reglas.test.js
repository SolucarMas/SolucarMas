// V3.0 fase 5 · Pruebas del asistente por reglas (sin navegador): node tests/unidad/asistente_reglas.test.js
const A = require('../../asistente-reglas.js');
let fails = 0, n = 0;
const ok = (name, cond, extra = '') => { n++; if (!cond) fails++; console.log((cond ? 'PASS' : 'FAIL') + ': ' + name + (extra ? ' — ' + extra : '')); };
const top = t => A.interpret(t).systems[0]?.id;
ok('síntoma de frenos → frenos + advertencia', top('Mi auto hace ruido al frenar') === 'frenos' && A.interpret('Mi auto hace ruido al frenar').safety);
ok('nombre de pieza → sistema', top('necesito pastillas delanteras') === 'frenos' && top('cambio de aceite y filtro') === 'mantencion' && top('patina el embrague') === 'transmision');
ok('no parte → eléctrico (sin advertencia de frenos)', top('el auto no parte en las mañanas') === 'electrico' && !A.interpret('el auto no parte').safety);
ok('dirección → suspensión con advertencia', top('se va hacia un lado y el volante vibra') === 'suspension' && A.interpret('el volante vibra').safety);
ok('código OEM detectado', A.interpret('tengo el código 04465-0D090').code === '04465-0D090' && A.interpret('90915-YZZD2').code === '90915-YZZD2');
ok('un año no es un código', A.interpret('Toyota Yaris 2015').code === null);
ok('texto sin relación: no adivina', A.interpret('hola').systems.length === 0 && !A.interpret('hola').confident);
ok('vacío o nulo no falla', A.interpret('').systems.length === 0 && A.interpret(null).text === '');
ok('texto largo se recorta a 300', A.interpret('x'.repeat(1000)).text.length === 300);
ok('tildes y mayúsculas', top('RUIDO AL FRENAR') === 'frenos' && top('Batería descargada') === 'electrico');
const amb = A.interpret('pastillas y batería');
ok('empate entre sistemas: no se declara seguro', amb.systems.length === 2 && !amb.confident, JSON.stringify(amb.systems));
console.log(`\n${n - fails}/${n} pruebas OK`); process.exit(fails ? 1 : 0);
