/**
 * ============================================================
 *  PUENTE  App "Cuadre"  <->  Base de datos en Google Drive
 * ============================================================
 *  Qué hace:
 *   - Recibe lo que anotan los celulares y lo guarda en la tabla
 *     "🗄️ Datos" (movimientos) y "🗂️ Listas" (categorías, ingresos,
 *     deudas y metas). Una fila por cosa, nunca se mueve nada.
 *   - Las pestañas bonitas (meses, Resumen, Deudas, Metas) se arman
 *     solas con fórmulas a partir de esas dos tablas.
 *   - Devuelve a los celulares todo lo guardado (también lo que se
 *     agregue a mano al final de las tablas).
 *   - Atiende un celular a la vez: dos personas nunca se pisan.
 *   - Lo borrado no se elimina: se marca "borrado" (se puede recuperar).
 *   - Guarda una copia .xlsx cada noche en
 *     "Finanzas Personales / Respaldos" (se guardan las últimas 30).
 *
 *  Pasos (solo una vez):
 *   1. Cambia CLAVE_FAMILIA por una clave tuya y guarda (💾).
 *   2. Arriba elige la función "configurar" y dale ▶ Ejecutar.
 *      Acepta los permisos (Avanzado → Ir a ... → Permitir).
 *      (La clave queda guardada en el proyecto: si después pegas una
 *       versión nueva de este código, no tienes que volver a ponerla.)
 *   3. Implementar → Nueva implementación → Aplicación web.
 *      Ejecutar como: Yo.  Quién tiene acceso: Cualquier persona.
 *   4. Copia la URL que termina en /exec y pégala en la app.
 *
 *  Para ACTUALIZAR este código más adelante (sin cambiar el enlace):
 *   Implementar → Administrar implementaciones → ✏️ (editar) →
 *   Versión: "Nueva versión" → Implementar.
 *   ⚠️ NUNCA uses "Nueva implementación" para actualizar: eso crea
 *   un enlace nuevo y la app dejaría de encontrar la base de datos.
 * ============================================================
 */

const CLAVE_FAMILIA = 'CAMBIA-ESTA-CLAVE';   // <-- ✏️ pon aquí tu clave (sin espacios)

const ID_HOJA = 'PON-AQUI-EL-ID-DEL-EXCEL';
const ID_CARPETA = 'PON-AQUI-EL-ID-DE-LA-CARPETA'; // Finanzas Personales
const RESPALDOS_A_GUARDAR = 30;
const VERSION_PUENTE = 4;

const HOJA_DATOS = 'Datos';     // la pestaña se llama "🗄️ Datos" (se busca por esta palabra)
const HOJA_LISTAS = 'Listas';   // "🗂️ Listas"

// Columnas de cada tabla (se buscan por el nombre del encabezado, así que el orden no importa)
const COLS_DATOS = ['id', 'tipo', 'anio', 'mes', 'fecha', 'nombre', 'valor', 'dia', 'cat', 'quien', 'nota', 'pagado', 'actualizado', 'por', 'borrado'];
const COLS_LISTAS = ['id', 'tipo', 'nombre', 'presupuesto', 'tipo_gasto', 'debia_inicio', 'interes', 'cuota', 'objetivo', 'fecha', 'ya_tenia', 'auto', 'actualizado', 'por', 'borrado'];

// Campos que manda la app para cada tipo de movimiento
const CAMPOS = {
  fijos:    ['pagado', 'nombre', 'valor', 'dia', 'cat'],
  cuotas:   ['pagado', 'nombre', 'valor', 'dia', 'nota'],
  ingresos: ['fecha', 'nombre', 'valor', 'quien', 'nota'],
  ahorro:   ['fecha', 'nombre', 'valor', 'quien', 'nota'],
  gastos:   ['fecha', 'nombre', 'valor', 'quien', 'nota']
};
// Listas: campo de la app -> columna de la tabla
const CAMPOS_LISTA = {
  categoria: { n: 'nombre', p: 'presupuesto', t: 'tipo_gasto' },
  ingreso:   { n: 'nombre' },
  deuda:     { n: 'nombre', inicial: 'debia_inicio', interes: 'interes', cuota: 'cuota' },
  meta:      { n: 'nombre', objetivo: 'objetivo', fecha: 'fecha', tenia: 'ya_tenia' }
};
// Cuántas caben en las pestañas de vista del Excel (Ajustes, Deudas, Metas)
const CAPACIDAD = { categoria: 30, ingreso: 13, deuda: 12, meta: 10 };

// Qué movimientos usan el nombre de cada lista: lista -> [[tipo de movimiento, columna]]
const USOS = { categoria: [['gastos', 'nombre'], ['fijos', 'cat']], ingreso: [['ingresos', 'nombre']], deuda: [['cuotas', 'nombre']], meta: [['ahorro', 'nombre']] };

const TEXTO = { nombre: 1, cat: 1, quien: 1, nota: 1, tipo_gasto: 1 };
const NUMERO = { valor: 1, dia: 1, presupuesto: 1, debia_inicio: 1, cuota: 1, objetivo: 1, ya_tenia: 1 };

// ------------------------------------------------------------
//  Entradas web
// ------------------------------------------------------------
function doGet() {
  return salida_({ ok: true, app: 'cuadre', version: VERSION_PUENTE });
}

function claveGuardada_() {
  if (CLAVE_FAMILIA && CLAVE_FAMILIA !== 'CAMBIA-ESTA-CLAVE') return CLAVE_FAMILIA;
  return PropertiesService.getScriptProperties().getProperty('CLAVE') || '';
}

// Deja la clave guardada y el respaldo nocturno activado aunque nadie haya ejecutado "configurar"
function asegurar_() {
  try {
    const props = PropertiesService.getScriptProperties();
    if (CLAVE_FAMILIA && CLAVE_FAMILIA !== 'CAMBIA-ESTA-CLAVE' && props.getProperty('CLAVE') !== CLAVE_FAMILIA) props.setProperty('CLAVE', CLAVE_FAMILIA);
    if (!props.getProperty('INICIO')) { activarRespaldo_(); props.setProperty('INICIO', String(Date.now())); }
  } catch (e) { /* nunca debe frenar la sincronización */ }
}

function activarRespaldo_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'respaldoDiario') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('respaldoDiario').timeBased().everyDays(1).atHour(23).create();
}

// Cuándo fue el último respaldo (la app avisa si pasan 3 días sin uno)
function estadoRespaldo_() {
  const props = PropertiesService.getScriptProperties();
  const ts = Number(props.getProperty('RESPALDO_TS')) || 0, ini = Number(props.getProperty('INICIO')) || Date.now();
  return { ts: ts, error: props.getProperty('RESPALDO_ERROR') || '', viejo: Date.now() - (ts || ini) > 3 * 86400000 };
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); }
  catch (err) { return salida_({ ok: false, error: 'Petición inválida' }); }

  const clave = claveGuardada_();
  if (!clave) return salida_({ ok: false, code: 'clave', error: 'Falta poner la clave en el puente' });
  if (String(req.k || '') !== clave) return salida_({ ok: false, code: 'clave', error: 'Clave incorrecta' });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return salida_({ ok: false, code: 'ocupado', error: 'La base de datos está ocupada, se reintenta sola' });
  try {
    asegurar_();
    const res = procesar_(Array.isArray(req.ops) ? req.ops : [], String(req.quien || ''));
    res.ok = true;
    return salida_(res);
  } catch (err) {
    return salida_({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function salida_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ------------------------------------------------------------
//  Proceso principal: aplicar cambios y devolver todo
// ------------------------------------------------------------
function procesar_(ops, quien) {
  const ss = SpreadsheetApp.openById(ID_HOJA);
  const ctx = { ss: ss, tz: ss.getSpreadsheetTimeZone(), quien: quien, ahora: new Date() };
  ctx.config = leerConfig_(ctx);
  ctx.datos = abrirTabla_(ctx, HOJA_DATOS, COLS_DATOS);
  ctx.listas = abrirTabla_(ctx, HOJA_LISTAS, COLS_LISTAS);

  const res = { aplicadas: [], omitidas: [], errores: [] };
  ops.forEach(function (op) {
    try {
      if (aplicar_(ctx, op)) res.aplicadas.push(op.opId);
      else res.omitidas.push(op.opId);
    } catch (err) {
      res.errores.push({ opId: op && op.opId, error: String(err && err.message || err) });
    }
  });
  guardarTabla_(ctx.datos);
  guardarTabla_(ctx.listas);

  res.estado = leerTodo_(ctx);
  guardarTabla_(ctx.datos);    // por si se le puso código a filas escritas a mano
  guardarTabla_(ctx.listas);
  SpreadsheetApp.flush();
  res.ts = Date.now();
  res.version = VERSION_PUENTE;
  return res;
}

// ------------------------------------------------------------
//  Tablas planas: leer, cambiar en memoria y escribir solo lo cambiado
// ------------------------------------------------------------
function buscarHoja_(ss, texto) {
  const hs = ss.getSheets();
  for (let i = 0; i < hs.length; i++) if (hs[i].getName().indexOf(texto) >= 0) return hs[i];
  return null;
}

function abrirTabla_(ctx, nombre, cols) {
  const sh = buscarHoja_(ctx.ss, nombre);
  if (!sh) throw new Error('No encuentro la pestaña "' + nombre + '" en el Excel');
  const ancho = Math.max(sh.getLastColumn(), cols.length);
  const enc = sh.getRange(1, 1, 1, ancho).getValues()[0].map(function (x) { return String(x).trim().toLowerCase(); });
  const col = {};
  cols.forEach(function (c) {
    const k = enc.indexOf(c);
    if (k < 0) throw new Error('A la pestaña "' + sh.getName() + '" le falta la columna "' + c + '" (fila 1)');
    col[c] = k;
  });
  const n = Math.max(0, sh.getLastRow() - 1);
  const vals = n ? sh.getRange(2, 1, n, ancho).getValues() : [];
  const t = { sh: sh, col: col, ancho: ancho, vals: vals, nOrig: n, sucias: {}, idx: {} };
  vals.forEach(function (r, i) { const id = String(r[col.id] || '').trim(); if (id && t.idx[id] === undefined) t.idx[id] = i; });
  return t;
}

function celda_(t, i, c) { return t.vals[i][t.col[c]]; }
function poner_(t, i, c, v) { t.vals[i][t.col[c]] = v; t.sucias[i] = true; }

function filaNueva_(t, id) {
  const r = []; for (let k = 0; k < t.ancho; k++) r.push('');
  r[t.col.id] = id; r[t.col.borrado] = false;
  if (t.col.pagado !== undefined) r[t.col.pagado] = false;
  t.vals.push(r);
  const i = t.vals.length - 1;
  t.idx[id] = i; t.sucias[i] = true;
  return i;
}

function guardarTabla_(t) {
  const filas = Object.keys(t.sucias).map(Number).sort(function (a, b) { return a - b; });
  if (!filas.length) return;
  // ¿hay que abrir espacio al final de la hoja?
  const ultimaNecesaria = t.vals.length + 1;
  const max = t.sh.getMaxRows();
  if (ultimaNecesaria > max) {
    const faltan = ultimaNecesaria - max + 500;
    t.sh.insertRowsAfter(max, faltan);
    const modelo = t.sh.getRange(2, 1, 1, t.sh.getMaxColumns());
    const nuevas = t.sh.getRange(max + 1, 1, faltan, t.sh.getMaxColumns());
    modelo.copyTo(nuevas, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    modelo.copyTo(nuevas, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
  }
  // escribir en bloques de filas seguidas
  let ini = filas[0], prev = filas[0];
  const volcar = function (a, b) {
    t.sh.getRange(a + 2, 1, b - a + 1, t.ancho).setValues(t.vals.slice(a, b + 1));
  };
  for (let k = 1; k < filas.length; k++) {
    if (filas[k] !== prev + 1) { volcar(ini, prev); ini = filas[k]; }
    prev = filas[k];
  }
  volcar(ini, prev);
  t.sucias = {};
}

// ------------------------------------------------------------
//  Conversión de valores
// ------------------------------------------------------------
function textoSeguro_(v) {
  let s = (v === null || v === undefined) ? '' : String(v);
  s = s.slice(0, 300);
  if (/^[=+\-@]/.test(s)) s = "'" + s;   // que nunca se vuelva fórmula
  return s;
}

function aCelda_(ctx, campo, v) {
  if (campo === 'pagado' || campo === 'borrado') return v === true || v === 'true' || v === 'TRUE';
  if (campo === 'fecha') {
    if (!v) return '';
    try { return Utilities.parseDate(String(v).slice(0, 10), ctx.tz, 'yyyy-MM-dd'); } catch (e) { return ''; }
  }
  if (campo === 'interes') return (v === '' || v === null || v === undefined || isNaN(Number(v))) ? '' : Number(v);
  if (NUMERO[campo]) return (v === '' || v === null || v === undefined || isNaN(Number(v))) ? '' : Math.round(Number(v));
  return textoSeguro_(v);
}

function numero_(x) {
  if (x === '' || x === null || x === undefined) return '';
  if (typeof x === 'number') return x;
  const s = String(x).replace(/[^\d,.\-]/g, '').replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return isNaN(n) ? '' : n;
}

function deCelda_(ctx, campo, x) {
  if (campo === 'pagado' || campo === 'borrado') return x === true || String(x).toUpperCase() === 'TRUE';
  if (campo === 'fecha') {
    if (x instanceof Date) return Utilities.formatDate(x, ctx.tz, 'yyyy-MM-dd');
    const s = String(x || '').trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
  }
  if (campo === 'interes') { const n = numero_(x); return n === '' ? 0 : n; }
  if (NUMERO[campo]) { const n = numero_(x); return n === '' ? '' : Math.round(n); }
  return (x === null || x === undefined) ? '' : String(x).replace(/^'/, '').trim();
}

function sello_(ctx, t, i, op) {
  poner_(t, i, 'actualizado', ctx.ahora);
  poner_(t, i, 'por', textoSeguro_((op && op.who) || ctx.quien || ''));
}

// ------------------------------------------------------------
//  Aplicar una operación: create / patch / delete
// ------------------------------------------------------------
function aplicar_(ctx, op) {
  if (!op || !op.id) throw new Error('Falta el código de la fila');
  const id = String(op.id).slice(0, 40);
  const f = op.f || {};

  // --- Listas (categorías, ingresos, deudas, metas)
  if (CAMPOS_LISTA[op.sec]) {
    const t = ctx.listas, mapa = CAMPOS_LISTA[op.sec];
    let i = t.idx[id];
    if (i !== undefined && String(celda_(t, i, 'tipo')) !== op.sec) throw new Error('Código repetido en otra lista');
    const viva = i !== undefined && !deCelda_(ctx, 'borrado', celda_(t, i, 'borrado'));
    if (op.op === 'delete') {
      if (!viva) return false;
      poner_(t, i, 'borrado', true); sello_(ctx, t, i, op);
      return true;
    }
    if (op.op === 'patch' && !viva) return false;          // la borraron desde el otro celular
    if (op.op !== 'patch' && op.op !== 'create') throw new Error('Operación desconocida: ' + op.op);
    if (!viva) {
      const vivas = contarVivas_(ctx, op.sec);
      if (vivas >= CAPACIDAD[op.sec]) throw new Error('El Excel tiene espacio para ' + CAPACIDAD[op.sec] + ' en ' + op.sec + ' y ya está lleno');
    }
    if (i === undefined) { i = filaNueva_(t, id); poner_(t, i, 'tipo', op.sec); }
    const auto = String(celda_(t, i, 'auto') || '').trim();
    const nombreAntes = viva ? deCelda_(ctx, 'nombre', celda_(t, i, 'nombre')) : '';
    Object.keys(mapa).forEach(function (campo) {
      if (!Object.prototype.hasOwnProperty.call(f, campo)) return;
      if (campo === 'objetivo' && auto === 'fondo') return;  // se calcula solo
      poner_(t, i, mapa[campo], aCelda_(ctx, mapa[campo], f[campo]));
    });
    poner_(t, i, 'borrado', false); sello_(ctx, t, i, op);
    const nombreAhora = deCelda_(ctx, 'nombre', celda_(t, i, 'nombre'));
    if (nombreAntes && nombreAhora && nombreAntes !== nombreAhora) renombrarUsos_(ctx, op.sec, nombreAntes, nombreAhora);
    return true;
  }

  // --- Movimientos del mes
  if (!CAMPOS[op.sec]) throw new Error('Sección desconocida: ' + op.sec);
  const t = ctx.datos;
  let i = t.idx[id];
  const viva = i !== undefined && !deCelda_(ctx, 'borrado', celda_(t, i, 'borrado'));
  if (op.op === 'delete') {
    if (!viva) return false;                                // ya estaba borrada
    poner_(t, i, 'borrado', true); sello_(ctx, t, i, op);
    return true;
  }
  if (op.op === 'patch' && !viva) return false;            // la borraron desde el otro celular
  if (op.op !== 'patch' && op.op !== 'create') throw new Error('Operación desconocida: ' + op.op);

  if (i === undefined) {
    const mes = Number(op.mes), anio = Number(op.anio) || ctx.config.anio;
    if (!(mes >= 1 && mes <= 12)) throw new Error('Mes inválido: ' + op.mes);
    if (!(anio >= 2000 && anio <= 2100)) throw new Error('Año inválido: ' + op.anio);
    i = filaNueva_(t, id);
    poner_(t, i, 'tipo', op.sec); poner_(t, i, 'anio', anio); poner_(t, i, 'mes', mes);
  }
  CAMPOS[op.sec].forEach(function (c) {
    if (Object.prototype.hasOwnProperty.call(f, c)) poner_(t, i, c, aCelda_(ctx, c, nombreActual_(ctx, op, c, f[c])));
  });
  poner_(t, i, 'borrado', false); sello_(ctx, t, i, op);
  return true;
}

// Al renombrar una deuda, meta o categoría, todos sus movimientos (de cualquier año y celular) toman el nombre nuevo
function renombrarUsos_(ctx, sec, antes, ahora) {
  const t = ctx.datos;
  for (let i = 0; i < t.vals.length; i++) {
    const tipo = String(celda_(t, i, 'tipo')).trim();
    USOS[sec].forEach(function (u) {
      if (tipo === u[0] && deCelda_(ctx, u[1], celda_(t, i, u[1])) === antes) poner_(t, i, u[1], textoSeguro_(ahora));
    });
  }
}

// El movimiento trae el código de su lista: si ya la renombraron en otro celular, se usa el nombre actual
function nombreActual_(ctx, op, campo, valor) {
  const id = op.ref && op.ref[campo];
  const i = id ? ctx.listas.idx[String(id)] : undefined;
  return i === undefined ? valor : (deCelda_(ctx, 'nombre', celda_(ctx.listas, i, 'nombre')) || valor);
}

function contarVivas_(ctx, tipo) {
  const t = ctx.listas; let n = 0;
  for (let i = 0; i < t.vals.length; i++) {
    if (String(celda_(t, i, 'tipo')) === tipo && !deCelda_(ctx, 'borrado', celda_(t, i, 'borrado')) &&
        String(celda_(t, i, 'nombre')).trim()) n++;
  }
  return n;
}

// ------------------------------------------------------------
//  Leer todo: configuración + listas + movimientos
// ------------------------------------------------------------
function leerConfig_(ctx) {
  const c = { anio: new Date().getFullYear(), mesesFondo: 6, catDeuda: '💳 Deudas', personas: [] };
  const aj = buscarHoja_(ctx.ss, 'Ajustes');
  if (aj) {
    const v = aj.getRange('C4:C6').getValues();
    c.anio = Number(v[0][0]) || c.anio;
    c.mesesFondo = Number(v[1][0]) || 0;
    c.catDeuda = String(v[2][0] || c.catDeuda);
    aj.getRange('I8:I13').getValues().forEach(function (r) { if (String(r[0]).trim()) c.personas.push(String(r[0]).trim()); });
  }
  return c;
}

function nuevoId_(p) { return p + Utilities.getUuid().replace(/-/g, '').slice(0, 10); }

// Revisa una fila: le pone código si no tiene (escrita a mano) y arregla códigos repetidos
function idFila_(t, i, vistos, prefijo) {
  let id = String(celda_(t, i, 'id') || '').trim();
  if (!id || vistos[id]) {
    id = nuevoId_(prefijo);
    poner_(t, i, 'id', id);
    t.idx[id] = i;
  }
  vistos[id] = true;
  return id;
}

function leerTodo_(ctx) {
  const cfg = ctx.config;
  const out = {
    anio: cfg.anio,
    config: { categorias: [], ingresos: [], personas: cfg.personas, catDeuda: cfg.catDeuda, mesesFondo: cfg.mesesFondo },
    deudas: [], metas: [], filas: [], cap: CAPACIDAD,
    url: ctx.ss.getUrl(), conteo: {}, borradas: [], respaldo: estadoRespaldo_()
  };

  // Listas
  const L = ctx.listas, vistosL = {};
  for (let i = 0; i < L.vals.length; i++) {
    const tipo = String(celda_(L, i, 'tipo')).trim();
    const nombre = String(celda_(L, i, 'nombre')).trim();
    if (!CAMPOS_LISTA[tipo] || !nombre) continue;
    const id = idFila_(L, i, vistosL, tipo.charAt(0));
    if (deCelda_(ctx, 'borrado', celda_(L, i, 'borrado'))) { out.borradas.push(id); continue; }
    const o = { id: id };
    const mapa = CAMPOS_LISTA[tipo];
    Object.keys(mapa).forEach(function (campo) {
      let v = deCelda_(ctx, mapa[campo], celda_(L, i, mapa[campo]));
      if (NUMERO[mapa[campo]] && v === '') v = 0;
      o[campo] = v;
    });
    o.auto = String(celda_(L, i, 'auto') || '').trim() === 'fondo' ? ['objetivo'] : [];
    if (tipo === 'categoria') out.config.categorias.push(o);
    else if (tipo === 'ingreso') out.config.ingresos.push(o);
    else if (tipo === 'deuda') out.deudas.push(o);
    else out.metas.push(o);
  }
  // Fondo de emergencia: meses de Ajustes × presupuesto de las categorías de necesidad
  const necesidad = out.config.categorias.filter(function (c) { return c.t === 'Necesidad'; })
    .reduce(function (s, c) { return s + (Number(c.p) || 0); }, 0);
  out.metas.forEach(function (m) { if (m.auto.length) m.objetivo = necesidad * (cfg.mesesFondo || 0); });

  // Movimientos
  const D = ctx.datos, vistosD = {};
  for (let i = 0; i < D.vals.length; i++) {
    const tipo = String(celda_(D, i, 'tipo')).trim();
    if (!CAMPOS[tipo]) continue;
    const nombre = String(celda_(D, i, 'nombre')).trim(), valor = numero_(celda_(D, i, 'valor'));
    if (!nombre && valor === '') continue;                   // fila vacía
    let anio = Number(celda_(D, i, 'anio')), mes = Number(celda_(D, i, 'mes'));
    const fecha = celda_(D, i, 'fecha');
    if (!(mes >= 1 && mes <= 12) && fecha instanceof Date) { mes = fecha.getMonth() + 1; poner_(D, i, 'mes', mes); }
    if (!(mes >= 1 && mes <= 12)) continue;                  // no se sabe de qué mes es
    if (!(anio >= 2000 && anio <= 2100)) { anio = (fecha instanceof Date) ? fecha.getFullYear() : cfg.anio; poner_(D, i, 'anio', anio); }
    const id = idFila_(D, i, vistosD, 'h');
    if (deCelda_(ctx, 'borrado', celda_(D, i, 'borrado'))) { out.borradas.push(id); continue; }
    const o = { id: id, anio: anio, mes: mes, sec: tipo };
    CAMPOS[tipo].forEach(function (c) { o[c] = deCelda_(ctx, c, celda_(D, i, c)); });
    out.filas.push(o);
  }
  out.conteo = { filas: out.filas.length, listas: out.config.categorias.length + out.config.ingresos.length + out.deudas.length + out.metas.length };
  return out;
}

// ------------------------------------------------------------
//  Respaldo .xlsx diario
// ------------------------------------------------------------
function respaldoDiario() {
  const props = PropertiesService.getScriptProperties();
  try {
    hacerRespaldo_();
    props.setProperty('RESPALDO_TS', String(Date.now()));
    props.deleteProperty('RESPALDO_ERROR');
  } catch (err) {
    props.setProperty('RESPALDO_ERROR', String(err && err.message || err).slice(0, 200));
    throw err;
  }
}

function hacerRespaldo_() {
  const ss = SpreadsheetApp.openById(ID_HOJA);
  const nombre = 'Respaldo Finanzas ' + Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd HH.mm');
  const carpeta = carpetaRespaldos_();
  const url = 'https://docs.google.com/spreadsheets/d/' + ID_HOJA + '/export?format=xlsx';
  const r = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('No se pudo exportar el respaldo (' + r.getResponseCode() + ')');
  carpeta.createFile(r.getBlob().setName(nombre + '.xlsx'));

  const archivos = [];
  const it = carpeta.getFiles();
  while (it.hasNext()) { const f = it.next(); if (f.getName().indexOf('Respaldo Finanzas') === 0) archivos.push(f); }
  archivos.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  archivos.slice(RESPALDOS_A_GUARDAR).forEach(function (f) { f.setTrashed(true); });
}

function carpetaRespaldos_() {
  const padre = DriveApp.getFolderById(ID_CARPETA);
  const it = padre.getFoldersByName('Respaldos');
  return it.hasNext() ? it.next() : padre.createFolder('Respaldos');
}

// ------------------------------------------------------------
//  Ejecutar UNA vez: guarda la clave, activa el respaldo diario y prueba todo
//  (se puede volver a ejecutar sin problema, por ejemplo para cambiar la clave)
// ------------------------------------------------------------
function configurar() {
  const props = PropertiesService.getScriptProperties();
  if (CLAVE_FAMILIA && CLAVE_FAMILIA !== 'CAMBIA-ESTA-CLAVE') props.setProperty('CLAVE', CLAVE_FAMILIA);
  if (!props.getProperty('CLAVE')) throw new Error('Primero cambia CLAVE_FAMILIA por una clave tuya y guarda.');
  activarRespaldo_();
  props.setProperty('INICIO', String(Date.now()));
  respaldoDiario();
  const res = procesar_([], 'configurar');
  Logger.log('✅ Listo. Leí ' + res.estado.filas.length + ' movimientos y ' + res.estado.conteo.listas +
    ' elementos de listas (año ' + res.estado.anio + '). La clave quedó guardada en el proyecto. ' +
    'Ya quedó el primer respaldo en Finanzas Personales / Respaldos. Si es la primera vez: Implementar → Nueva implementación. Si estás actualizando: Administrar implementaciones → ✏️ → Nueva versión.');
}
