// Prueba el detector con valores inventados, armados por partes para que él mismo no los marque aquí
const fs = require('fs'), path = require('path'), assert = require('assert'), { revisar } = require('./privados.js');
const x = n => 'aB3'.repeat(20).slice(0, n);
const debeVer = {
  'enlace del puente': 'https://script.google.com/macros' + '/s/' + 'AKfyc' + x(40) + '/exec',
  'Excel': 'https://docs.google.com/spreadsheets' + '/d/' + x(44) + '/edit',
  'carpeta': 'https://drive.google.com/drive' + '/folders/' + x(33),
  'código suelto': "const h = '" + '1' + x(43) + "'",
  'enlace de conexión': 'https://ejemplo.test/#' + 'c=' + x(60),
  'clave de Google': 'AI' + 'za' + x(35),
  'clave de GitHub': 'gh' + 'p_' + x(36),
  'correo': 'alguien' + '@' + 'correo.com',
  'celular': '300' + ' 123 ' + '4567',
};
for (const k in debeVer) { const m = revisar('a.md', debeVer[k]); assert(m.length, 'No detectó: ' + k); assert(!m.join().includes(debeVer[k]), 'Mostró el valor: ' + k); }
const gs = fs.readFileSync(path.join(__dirname, '../puente/Codigo.gs'), 'utf8');
assert.deepEqual(revisar('puente/Codigo.gs', gs), []);
for (const r of ['CAMBIA-ESTA-CLAVE\';', 'PON-AQUI-EL-ID-DEL-EXCEL', 'PON-AQUI-EL-ID-DE-LA-CARPETA']) assert(revisar('puente/Codigo.gs', gs.replace(r, r.endsWith(';') ? "mia';" : 'corto')).length, 'No detectó el cambio de ' + r);
for (const f of ['Finanzas.xlsx', 'Cuadre copia 2027-01-01.json', '.env']) assert(revisar(f, null).length, f);
assert.deepEqual(revisar('a.js', "valor:300000, 86400000, 'https://script.google.com/macros/s/PRUEBA/exec', camilobm42@users.noreply.github.com"), []);
console.log('✅ El detector de datos privados reconoce ' + (Object.keys(debeVer).length + 6) + ' casos inventados');
