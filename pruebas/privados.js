// Busca claves, enlaces privados y datos personales antes de publicar (el repositorio es público).
// Dice archivo, línea y tipo, pero NUNCA muestra el valor.  Uso: node pruebas/privados.js
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const REGLAS = [
  ['enlace real del puente', /script\.google(?:usercontent)?\.com\/(?:a\/[^/\s]+\/)?macros\/s\/[\w-]{20,}|\bAKfyc[\w-]{20,}/],
  ['código de un archivo o carpeta de Drive', /(?:\/d\/|\/folders\/|[?&]id=)[\w-]{20,}/],
  ['código que parece de Drive', /['"`]1[\w-]{24,}['"`]/],
  ['enlace de conexión con la clave adentro', /#c=[A-Za-z0-9+/=%]{20,}/],
  ['clave de un servicio', /\bAIza[\w-]{30,}|\bgh[pousr]_\w{30,}|\bgithub_pat_\w{20,}|\bsk-[\w-]{20,}|\bGOCSPX-[\w-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY/],
  ['correo', /[\w.+-]+@(?!users\.noreply\.github\.com|example\.)[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}/],
  ['celular', /(?:\+57[ -]?)?\b3\d{2}[ -]?\d{3}[ -]?\d{4}\b/],
];
// En el puente solo se publican los textos de relleno
const RELLENO = { CLAVE_FAMILIA: 'CAMBIA-ESTA-CLAVE', ID_HOJA: 'PON-AQUI-EL-ID-DEL-EXCEL', ID_CARPETA: 'PON-AQUI-EL-ID-DE-LA-CARPETA' };
const ARCHIVO_DATOS = /\.(xlsx?|xlsm|csv|env)$|(^|\/)\.env|cuadre copia.*\.json$/i;

function revisar(nombre, texto) {
  const malos = [];
  if (ARCHIVO_DATOS.test(nombre)) malos.push(`${nombre}: parece un archivo de datos`);
  if (texto === null) return malos;
  texto.split('\n').forEach((linea, i) => REGLAS.forEach(([tipo, re]) => { if (re.test(linea)) malos.push(`${nombre}:${i + 1}: ${tipo}`); }));
  if (/\.gs$/.test(nombre)) for (const k in RELLENO) {
    const m = texto.match(new RegExp('^\\s*(?:const|var|let)\\s+' + k + '\\s*=\\s*([\'"`])(.*?)\\1', 'm'));
    if (!m || m[2] !== RELLENO[k]) malos.push(`${nombre}: ${k} no tiene el texto de relleno`);
  }
  return malos;
}
function revisarRepositorio() {
  const raiz = path.join(__dirname, '..');
  // incluye lo que todavía no se ha guardado en git
  const lista = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: raiz, encoding: 'utf8' }).split('\0').filter(Boolean);
  return [...new Set(lista)].filter(f => fs.existsSync(path.join(raiz, f))).flatMap(f => {
    const b = fs.readFileSync(path.join(raiz, f)); return revisar(f, b.includes(0) ? null : b.toString('utf8'));
  });
}
module.exports = { revisar };
if (require.main === module) {
  const malos = revisarRepositorio();
  if (malos.length) { console.log('❌ Posibles datos privados. NO publicar:\n' + malos.map(m => '   - ' + m).join('\n')); process.exit(1); }
  console.log('✅ Sin claves, enlaces privados ni datos personales a la vista');
}
