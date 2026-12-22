// Google Sheets simulado con DATOS INVENTADOS, para probar el puente real (puente/Codigo.gs) sin tocar nada de verdad
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
const colN = s => [...s].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);
function a1(s){ const m=s.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/); const c1=colN(m[1]), r1=+m[2]; return [r1,c1,(m[4]?+m[4]:r1)-r1+1,(m[3]?colN(m[3]):c1)-c1+1]; }
class Sheet{
  constructor(name, rows, cols){ this.name=name; this.d=Array.from({length:rows},()=>Array(cols).fill('')); this.inserts=0; }
  getName(){return this.name} getMaxRows(){return this.d.length} getMaxColumns(){return this.d[0].length}
  getLastRow(){ for(let i=this.d.length-1;i>=0;i--) if(this.d[i].some(x=>x!==''&&x!==null)) return i+1; return 0; }
  getLastColumn(){ let m=0; this.d.forEach(r=>r.forEach((x,j)=>{ if(x!==''&&x!==null) m=Math.max(m,j+1); })); return m; }
  insertRowsAfter(a,n){ this.inserts++; this.d.splice(a,0,...Array.from({length:n},()=>Array(this.d[0].length).fill(''))); }
  getRange(r,c,nr,nc){ if(typeof r==='string') [r,c,nr,nc]=a1(r); nr=nr||1; nc=nc||1; const sh=this;
    if(r+nr-1>sh.d.length) throw new Error('Rango fuera de la hoja');
    return { getValues:()=>Array.from({length:nr},(_,i)=>sh.d[r-1+i].slice(c-1,c-1+nc)),
      setValues(v){ if(v.length!==nr||v.some(x=>x.length!==nc)) throw new Error('Tamaño distinto'); v.forEach((row,i)=>row.forEach((x,j)=>sh.d[r-1+i][c-1+j]=x)); }, copyTo(){} }; }
}
const pad = n => String(n).padStart(2,'0');
const fechaDe = s => { const [y,m,d]=s.split('-').map(Number); return new Date(y,m-1,d); };
const COLS_D = ['id','tipo','anio','mes','fecha','nombre','valor','dia','cat','quien','nota','pagado','actualizado','por','borrado'];
const COLS_L = ['id','tipo','nombre','presupuesto','tipo_gasto','debia_inicio','interes','cuota','objetivo','fecha','ya_tenia','auto','actualizado','por','borrado'];
// 10 pagos fijos + 2 cuotas por mes = 144 movimientos
const FIJOS = [['Arriendo',1000000,5,'🏠 Vivienda'],['Internet',60000,5,'💡 Servicios'],['Agua',50000,10,'💡 Servicios'],['Energía',90000,15,'💡 Servicios'],['Guardería',200000,5,'📚 Educación'],['Seguro',150000,20,'🛡️ Seguros'],['Piscina',80000,1,'🩺 Salud'],['Celular',40000,25,'💡 Servicios'],['Música',20000,28,'📺 Suscripciones'],['Aseo',100000,30,'📦 Otro']];
const CUOTAS = [['Tarjeta Azul',300000,15],['Préstamo Uno',100000,20]];
const CATS = [['🏠 Vivienda',1000000,'Necesidad'],['💡 Servicios',240000,'Necesidad'],['🛒 Mercado',500000,'Necesidad'],['📚 Educación',200000,'Necesidad'],['🛡️ Seguros',150000,'Necesidad'],['🩺 Salud',80000,'Necesidad'],['💳 Deudas',400000,'Ahorro y deudas'],['🚗 Transporte',100000,'Gusto'],['📺 Suscripciones',20000,'Gusto'],['💅 Belleza',0,'Gusto'],['📦 Otro',100000,'Gusto']];
const FONDO = 6*2170000;
function nuevoLibro(filas){
  const D=new Sheet('🗄️ Datos',filas||3000,15), L=new Sheet('🗂️ Listas',300,15), aj=new Sheet('⚙️ Ajustes',40,16);
  D.d[0]=COLS_D.slice(); L.d[0]=COLS_L.slice(); let i=1, j=1;
  for(let m=1;m<=12;m++){ FIJOS.forEach((f,k)=>{ D.d[i++]=['f'+m+'_'+k,'fijos',2027,m,'',f[0],f[1],f[2],f[3],'','',false,'','inicio',false]; });
    CUOTAS.forEach((f,k)=>{ D.d[i++]=['q'+m+'_'+k,'cuotas',2027,m,'',f[0],f[1],f[2],'','','',false,'','inicio',false]; }); }
  const pon=o=>{ L.d[j]=COLS_L.map(c=>c==='id'?'l'+j:c==='borrado'?false:(o[c]!==undefined?o[c]:'')); j++; };
  CATS.forEach(c=>pon({tipo:'categoria',nombre:c[0],presupuesto:c[1],tipo_gasto:c[2]}));
  ['💼 Salario','🌿 Ventas'].forEach(n=>pon({tipo:'ingreso',nombre:n}));
  pon({tipo:'deuda',nombre:'Tarjeta Azul',debia_inicio:10000000,cuota:300000}); pon({tipo:'deuda',nombre:'Préstamo Uno',debia_inicio:2000000,cuota:100000});
  pon({tipo:'meta',nombre:'🐷 Fondo de emergencia',auto:'fondo'}); pon({tipo:'meta',nombre:'✈️ Viaje',objetivo:3000000,fecha:fechaDe('2027-12-01')});
  aj.d[3][2]=2027; aj.d[4][2]=6; aj.d[5][2]='💳 Deudas'; aj.d[7][8]='Ana'; aj.d[8][8]='Luis';
  const hojas=[aj,D,L];
  return {D,L,aj,getSheets:()=>hojas,getSpreadsheetTimeZone:()=>'America/Bogota',getUrl:()=>'https://docs.google.com/x'};
}
const CODIGO = fs.readFileSync(path.join(__dirname,'../puente/Codigo.gs'),'utf8').replace(/^const /gm,'var ');
function crear(){
  const M = {LIBRO:nuevoLibro(), PROPS:{}, triggers:[], archivos:[], exportaOk:true};
  const ctx = {
    SpreadsheetApp:{openById:()=>M.LIBRO, flush(){}, CopyPasteType:{}},
    Utilities:{parseDate:s=>fechaDe(s), formatDate:d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()), getUuid:()=>crypto.randomUUID()},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
    ContentService:{createTextOutput:t=>({t,setMimeType(){return this;}}),MimeType:{JSON:1}},
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>k in M.PROPS?M.PROPS[k]:null,setProperty:(k,v)=>{M.PROPS[k]=String(v);},deleteProperty:k=>{delete M.PROPS[k];}})},
    ScriptApp:{getProjectTriggers:()=>M.triggers.slice(),deleteTrigger:t=>{M.triggers.splice(M.triggers.indexOf(t),1);},getOAuthToken:()=>'',
      newTrigger:f=>({timeBased:()=>({everyDays:()=>({atHour:()=>({create(){M.triggers.push({getHandlerFunction:()=>f});}})})})})},
    UrlFetchApp:{fetch:()=>({getResponseCode:()=>M.exportaOk?200:403,getBlob:()=>({setName(n){return {n};}})})},
    DriveApp:{getFolderById:()=>({getFoldersByName:()=>({hasNext:()=>true,next:()=>({createFile:b=>M.archivos.push(b.n),getFiles:()=>({hasNext:()=>false})})})})},
    Logger:{log(){}}, console, Date, Math, JSON, Object, String, Number, Array, isNaN };
  vm.createContext(ctx); vm.runInContext(CODIGO, ctx);
  M.ctx=ctx; M.recargar=clave=>vm.runInContext(clave?CODIGO.replace("'CAMBIA-ESTA-CLAVE';   //","'"+clave+"';   //"):CODIGO, ctx);
  M.crudo=body=>ctx.doPost({postData:{contents:body}}).t;
  M.post=(ops,k,quien)=>JSON.parse(M.crudo(JSON.stringify({k:k===undefined?'prueba123':k,ops,quien:quien||''})));
  return M;
}
module.exports = {crear, nuevoLibro, pad, FONDO};
