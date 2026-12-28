// Pruebas del puente (puente/Codigo.gs) con datos inventados.  Uso: node pruebas/test_puente.js
const fs = require('fs'), assert = require('assert');
const sim = require('./simulador.js'), pad = sim.pad;
const M = sim.crear(); const post = (ops,k,q)=>M.post(ops,k,q);

// ---- cliente (misma lógica que la app) ----
const html = fs.readFileSync(__dirname+'/../index.html','utf8');
const CAMPOS = {fijos:['pagado','nombre','valor','dia','cat'],cuotas:['pagado','nombre','valor','dia','nota'],ingresos:['fecha','nombre','valor','quien','nota'],ahorro:['fecha','nombre','valor','quien','nota'],gastos:['fecha','nombre','valor','quien','nota']};
const fnSrc = html.match(/function defaults\(sec\)[\s\S]*?\n}\n/)[0] + html.match(/function aplicarOps\(filas, ops\)\{[\s\S]*?\n}\n/)[0];
const cli = new Function('CAMPOS', fnSrc + 'return {aplicarOps};')(CAMPOS);
let n=0; const uid=p=>(p||'c')+(++n);
class Cel{ constructor(who){ this.who=who; this.data=null; this.out=[]; }
  vista(){ return cli.aplicarOps(this.data?this.data.filas:[], this.out); }
  op(o){ o.opId=uid('o'); o.who=this.who; if(CAMPOS[o.sec] && !o.anio) o.anio=2027; this.out.push(o); return o; }
  sync(){ const lote=this.out.slice(); const j=post(lote,'prueba123',this.who); assert(j.ok, j.error); const done=new Set([...j.aplicadas,...j.omitidas,...j.errores.map(e=>e.opId)]); this.out=this.out.filter(o=>!done.has(o.opId)); this.data=j.estado; return j; } }
const norm = rows => JSON.stringify(rows.map(r=>({...r})).sort((a,b)=>a.id<b.id?-1:1));
const filaDe = (sh,id) => sh.d.find(r=>r[0]===id);
let ok=0; const t=(name,fn)=>{ fn(); ok++; console.log('✅', name); };

t('Sin clave puesta, el puente lo dice claro', ()=>{ const j=post([], 'loquesea'); assert(!j.ok && j.code==='clave' && /Falta/.test(j.error)); });
t('configurar() guarda la clave; al pegar código nuevo sin clave sigue funcionando', ()=>{
  M.recargar('prueba123');
  M.ctx.configurar(); assert.equal(M.PROPS.CLAVE, 'prueba123');
  M.recargar();           // código nuevo pegado tal cual (con CAMBIA-ESTA-CLAVE)
  assert(post([]).ok); const j=post([], 'mala'); assert(!j.ok && j.code==='clave');
});

const A=new Cel('Ana'), B=new Cel('Luis');
t('Primera lectura: los 144 pagos migrados, listas y ajustes', ()=>{ A.sync(); B.sync();
  assert.equal(A.data.filas.length, 144); assert.equal(A.data.anio, 2027);
  assert.equal(A.data.filas.filter(r=>r.mes===6 && r.sec==='fijos').length, 10);
  assert.equal(A.data.filas.filter(r=>r.mes===6 && r.sec==='cuotas').length, 2);
  assert.equal(norm(A.data.filas), norm(B.data.filas));
  assert.equal(A.data.config.personas.join(), 'Ana,Luis');
  assert.equal(A.data.config.categorias.length, 11); assert.equal(A.data.config.ingresos.length, 2);
  assert.equal(A.data.deudas.length, 2); assert.equal(A.data.metas.length, 2);
  const fondo = A.data.metas.find(m=>m.auto.includes('objetivo')); assert(fondo); assert.equal(fondo.objetivo, sim.FONDO);
  assert.equal(A.data.config.mesesFondo, 6);
  const d = A.data.deudas.find(x=>x.n==='Tarjeta Azul'); assert.equal(d.inicial, 10000000); assert.equal(d.cuota, 300000);
  assert.equal(A.data.metas.find(m=>m.n==='✈️ Viaje').fecha, '2027-12-01');
  assert(A.data.filas.every(r=>r.anio===2027));
});

t('Dos celulares anotan sin internet y luego suben: nada se pisa', ()=>{
  for(let i=0;i<5;i++) A.op({op:'create',id:uid('A'),mes:1,sec:'gastos',f:{fecha:'2027-01-0'+(i+1),nombre:'🛒 Mercado',valor:1000*(i+1),quien:'Ana',nota:''}});
  for(let i=0;i<4;i++) B.op({op:'create',id:uid('B'),mes:1,sec:'gastos',f:{fecha:'2027-01-1'+i,nombre:'🍔 Restaurante',valor:500*(i+1),quien:'Luis',nota:'x'}});
  const vistaA = A.vista();
  A.sync(); B.sync(); A.sync();
  assert.equal(A.data.filas.filter(r=>r.sec==='gastos').length, 9);
  assert.equal(norm(A.data.filas), norm(B.data.filas));
  vistaA.filter(r=>r.sec==='gastos').forEach(r=>{ const s=A.data.filas.find(x=>x.id===r.id); assert.deepEqual({...s},{...r}); });
  assert.equal(M.LIBRO.D.getLastRow(), 1+144+9);
  const fila = filaDe(M.LIBRO.D, vistaA.find(r=>r.sec==='gastos').id);
  assert.equal(fila[1],'gastos'); assert.equal(fila[2],2027); assert(fila[4] instanceof Date); assert.equal(fila[13],'Ana'); assert(fila[12] instanceof Date); assert.equal(fila[14], false);
});

t('Uno cambia el valor y el otro chulea el mismo pago: ambos cambios quedan', ()=>{
  const arr = A.data.filas.find(r=>r.mes===3 && r.nombre==='Arriendo');
  A.op({op:'patch',id:arr.id,mes:3,sec:'fijos',f:{valor:1550000}});
  B.op({op:'patch',id:arr.id,mes:3,sec:'fijos',f:{pagado:true}});
  B.sync(); A.sync(); B.sync();
  const x = A.data.filas.find(r=>r.id===arr.id); assert.equal(x.valor,1550000); assert.equal(x.pagado,true);
  assert.equal(norm(A.data.filas), norm(B.data.filas));
  const f = filaDe(M.LIBRO.D, arr.id); assert.equal(f[6],1550000); assert.equal(f[11],true);
});

t('Borrar no elimina la fila: la marca "borrado" (recuperable) y no revive con un patch', ()=>{
  const g = A.data.filas.find(r=>r.sec==='gastos');
  A.op({op:'delete',id:g.id,mes:1,sec:'gastos'}); A.sync();
  assert.equal(filaDe(M.LIBRO.D,g.id)[14], true);
  B.op({op:'patch',id:g.id,mes:1,sec:'gastos',f:{valor:999}}); const j=B.sync();
  assert.equal(j.omitidas.length,1); assert(!B.data.filas.some(r=>r.id===g.id));
  // "Subir mi copia" (create con el mismo id) sí la recupera
  A.op({op:'create',id:g.id,mes:1,sec:'gastos',f:{fecha:g.fecha,nombre:g.nombre,valor:g.valor,quien:g.quien,nota:g.nota}}); A.sync();
  assert(A.data.filas.some(r=>r.id===g.id)); assert.equal(M.LIBRO.D.d.filter(r=>r[0]===g.id).length, 1);
});

t('Reintento (se cortó internet a mitad): no duplica', ()=>{
  const o = {op:'create',id:'dup1',mes:2,anio:2027,sec:'ingresos',f:{fecha:'2027-02-01',nombre:'💼 Salario Luis',valor:2600000,quien:'Luis',nota:''},opId:'r1'};
  post([o]); post([o]); post([o]);
  A.sync(); assert.equal(A.data.filas.filter(r=>r.id==='dup1').length,1);
  assert.equal(M.LIBRO.D.d.filter(r=>r[0]==='dup1').length,1);
});

t('Pago recurrente en 10 meses', ()=>{
  for(let m=3;m<=12;m++) A.op({op:'create',id:'rec'+m,mes:m,sec:'fijos',f:{pagado:false,nombre:'Colegio',valor:450000,dia:5,cat:'📚 Educación'}});
  A.sync();
  for(let m=3;m<=12;m++){ const row=filaDe(M.LIBRO.D,'rec'+m); assert(row && row[3]===m && row[5]==='Colegio' && row[11]===false && row[7]===5); }
});

t('Movimientos de otro año quedan separados por la columna anio', ()=>{
  A.op({op:'create',id:'y28',mes:1,anio:2028,sec:'gastos',f:{fecha:'2028-01-05',nombre:'🛒 Mercado',valor:7,quien:'',nota:''}}); A.sync();
  assert.equal(A.data.filas.find(r=>r.id==='y28').anio, 2028); assert.equal(filaDe(M.LIBRO.D,'y28')[2], 2028);
});

t('Texto con = no se vuelve fórmula', ()=>{
  A.op({op:'create',id:'inj',mes:4,sec:'gastos',f:{fecha:'2027-04-01',nombre:'=IMPORTXML("x")',valor:1,quien:'',nota:'+1'}}); A.sync();
  const row = filaDe(M.LIBRO.D,'inj'); assert(row[5].startsWith("'=") && row[10].startsWith("'+"));
  assert.equal(A.data.filas.find(r=>r.id==='inj').nombre, '=IMPORTXML("x")');
});

t('Filas escritas a mano en el Excel llegan a la app (y reciben código)', ()=>{
  const D=M.LIBRO.D, r=D.getLastRow();
  D.d[r] = ['', 'gastos', '', '', new Date(2027,4,3), '🚗 Transporte', '80.000', '', '', 'Luis', '', false, '', '', false];   // sin id, sin año ni mes, valor como texto
  D.d[r+1] = ['', 'fijos', 2027, 7, '', 'Gimnasio', 90000, 10, '🩺 Salud', '', '', '', '', '', ''];
  A.sync();
  const g = A.data.filas.find(x=>x.nombre==='🚗 Transporte'); assert(g && g.mes===5 && g.anio===2027 && g.valor===80000 && g.fecha==='2027-05-03');
  assert(D.d[r][0] && D.d[r][0][0]==='h'); assert.equal(D.d[r][3],5); assert.equal(D.d[r][2],2027);
  assert(A.data.filas.some(x=>x.nombre==='Gimnasio' && x.mes===7 && x.pagado===false));
  // borrar a mano marcando la casilla
  D.d[r+1][14] = true; A.sync(); assert(!A.data.filas.some(x=>x.nombre==='Gimnasio'));
});

t('Si alguien duplica filas copiando y pegando en el Excel, se arreglan los códigos', ()=>{
  const D=M.LIBRO.D, fila = filaDe(D,'rec5'), r=D.getLastRow();
  D.d[r] = fila.slice(); D.d[r][5]='Colegio (copia)';
  A.sync();
  const ids = A.data.filas.map(x=>x.id); assert.equal(new Set(ids).size, ids.length);
  assert(A.data.filas.some(x=>x.nombre==='Colegio (copia)')); assert.notEqual(D.d[r][0],'rec5');
  A.op({op:'patch',id:'rec5',mes:5,sec:'fijos',f:{valor:451000}}); A.sync();
  assert.equal(filaDe(D,'rec5')[6], 451000); assert.equal(D.d[r][6], 450000);
});

t('Listas: crear deuda y metas desde dos celulares a la vez', ()=>{
  A.op({op:'create',id:'dNueva',sec:'deuda',f:{n:'Tarjeta',inicial:2000000,cuota:150000,interes:0.018}});
  B.op({op:'create',id:'mNuevaB',sec:'meta',f:{n:'🏖️ Playa',objetivo:3000000,fecha:'2027-07-01',tenia:0}});
  A.op({op:'create',id:'mNuevaA',sec:'meta',f:{n:'🚗 Carro',objetivo:9000000,fecha:'',tenia:500000}});
  A.sync(); B.sync(); A.sync();
  assert(A.data.deudas.some(d=>d.id==='dNueva' && d.inicial===2000000 && d.interes===0.018 && d.cuota===150000));
  const ms = A.data.metas.map(m=>m.n); assert(ms.includes('🏖️ Playa') && ms.includes('🚗 Carro'));
  assert.equal(norm(A.data.metas), norm(B.data.metas));
  assert.equal(A.data.metas.find(m=>m.id==='mNuevaB').fecha,'2027-07-01');
  assert.equal(filaDe(M.LIBRO.L,'dNueva')[1], 'deuda');
});
t('Listas: el objetivo del fondo de emergencia nunca se pisa y sigue los presupuestos', ()=>{
  const f = A.data.metas.find(m=>m.auto.length); A.op({op:'patch',id:f.id,sec:'meta',f:{objetivo:1,tenia:300000}}); A.sync();
  let x = A.data.metas.find(m=>m.id===f.id); assert.equal(x.objetivo,sim.FONDO); assert.equal(x.tenia,300000);
  const viv = A.data.config.categorias.find(c=>c.n==='🏠 Vivienda');
  A.op({op:'patch',id:viv.id,sec:'categoria',f:{p:1100000}}); A.sync();
  x = A.data.metas.find(m=>m.id===f.id); assert.equal(x.objetivo, sim.FONDO+600000);
});
t('Listas: renombrar y borrar categoría (queda marcada, no se elimina)', ()=>{
  const c = A.data.config.categorias.find(x=>x.n==='💅 Belleza'); A.op({op:'patch',id:c.id,sec:'categoria',f:{n:'💇 Belleza',p:50000}}); A.sync();
  assert.equal(A.data.config.categorias.find(x=>x.id===c.id).n,'💇 Belleza');
  A.op({op:'delete',id:c.id,sec:'categoria'}); A.sync(); assert(!A.data.config.categorias.some(x=>x.id===c.id));
  assert.equal(filaDe(M.LIBRO.L,c.id)[14], true);
});
t('Listas: si se llena, avisa con error claro y no se pierde lo demás', ()=>{
  for(let i=0;i<12;i++) A.op({op:'create',id:'dd'+i,sec:'deuda',f:{n:'Deuda '+i,inicial:1000}});
  A.op({op:'create',id:'okg',mes:6,sec:'gastos',f:{fecha:'2027-06-01',nombre:'x',valor:1,quien:'',nota:''}});
  const j = A.sync(); assert(j.errores.length>=1 && /espacio/.test(j.errores[0].error));
  assert.equal(A.data.deudas.length, 12); assert(A.data.filas.some(r=>r.id==='okg')); assert.equal(A.out.length,0);
});

t('Hoja llena: abre más filas al final sola', ()=>{
  M.LIBRO = sim.nuevoLibro(151);   // solo caben 6 filas más
  const C = new Cel('Ana'); C.sync();
  for(let i=0;i<20;i++) C.op({op:'create',id:'g'+i,mes:2,sec:'gastos',f:{fecha:'2027-02-02',nombre:'🛒 Mercado',valor:i,quien:'',nota:''}});
  C.sync();
  assert.equal(M.LIBRO.D.inserts, 1); assert(M.LIBRO.D.getMaxRows() >= 165);
  assert.equal(C.data.filas.length, 164);
  M.LIBRO = sim.nuevoLibro();
});

t('Error claro si alguien borra o renombra una columna de la base', ()=>{
  const L2 = sim.nuevoLibro(); L2.D.d[0][6]='plata'; M.LIBRO = L2;
  const j = post([]); assert(!j.ok && /valor/.test(j.error));
  M.LIBRO = sim.nuevoLibro();
});

t('Simulación al azar: 400 cambios de 2 celulares, ambos terminan iguales a la base', ()=>{
  const A=new Cel('Ana'), B=new Cel('Luis'); A.sync(); B.sync();
  let seed=42; const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
  const cels=[A,B];
  for(let step=0; step<400; step++){
    const c = cels[Math.floor(rnd()*2)], v = c.vista(), x = rnd();
    if(x<0.45){ const m=1+Math.floor(rnd()*12); c.op({op:'create',id:uid(c.who[0]),mes:m,sec:'gastos',f:{fecha:`2027-${pad(m)}-0${1+Math.floor(rnd()*9)}`,nombre:'🛒 Mercado',valor:Math.floor(rnd()*1e5),quien:c.who,nota:''}}); }
    else if(x<0.75 && v.length){ const r=v[Math.floor(rnd()*v.length)]; const f = (r.sec==='fijos'||r.sec==='cuotas') ? {pagado:rnd()>.5} : {valor:Math.floor(rnd()*1e5)}; c.op({op:'patch',id:r.id,mes:r.mes,sec:r.sec,f}); }
    else if(x<0.85 && v.length){ const r=v[Math.floor(rnd()*v.length)]; c.op({op:'delete',id:r.id,mes:r.mes,sec:r.sec}); }
    else c.sync();
  }
  A.sync(); B.sync(); A.sync();
  assert.equal(A.out.length+B.out.length, 0);
  assert.equal(norm(A.data.filas), norm(B.data.filas));
  const vivas = M.LIBRO.D.d.slice(1).filter(r=>r[0] && r[14]!==true).length;
  assert.equal(vivas, A.data.filas.length);
});
// ---------- casos de la revisión del 21-dic-2026 ----------
t('Renombrar una deuda en un celular mientras el otro abona con el nombre viejo: el abono sigue contando', ()=>{
  for(const orden of ['renombra primero','abona primero']){
    M.LIBRO = sim.nuevoLibro(); const A=new Cel('Ana'), B=new Cel('Luis'); A.sync(); B.sync();
    const d=A.data.deudas.find(x=>x.n==='Tarjeta Azul');
    A.op({op:'patch',id:d.id,sec:'deuda',f:{n:'Tarjeta Roja'}});
    A.data.filas.filter(r=>r.sec==='cuotas'&&r.nombre==='Tarjeta Azul').forEach(r=>A.op({op:'patch',id:r.id,mes:r.mes,sec:'cuotas',f:{nombre:'Tarjeta Roja'}}));
    B.op({op:'create',id:'abono',mes:1,sec:'cuotas',ref:{nombre:d.id},f:{pagado:true,nombre:'Tarjeta Azul',valor:300000,dia:3,nota:'Abono'}});
    if(orden==='renombra primero'){ A.sync(); B.sync(); } else { B.sync(); A.sync(); }
    A.sync(); assert.equal(A.data.filas.find(r=>r.id==='abono').nombre,'Tarjeta Roja',orden);
    assert(!A.data.filas.some(r=>r.nombre==='Tarjeta Azul'));
  }
  M.LIBRO = sim.nuevoLibro();
});
t('La base informa qué se borró desde la app y qué desapareció del Excel', ()=>{
  const A=new Cel('Ana'); A.sync(); A.op({op:'delete',id:'f1_0',mes:1,sec:'fijos'}); A.sync();
  assert(A.data.borradas.includes('f1_0'));
  const i=M.LIBRO.D.d.findIndex(r=>r[0]==='f1_1'); M.LIBRO.D.d.splice(i,1); A.sync();
  assert(!A.data.borradas.includes('f1_1') && !A.data.filas.some(r=>r.id==='f1_1')); M.LIBRO = sim.nuevoLibro();
});
t('El respaldo nocturno se activa solo, guarda la fecha y avisa si falla', ()=>{
  const M2=sim.crear(); M2.recargar('prueba123');
  let e=M2.post([]).estado; assert.equal(M2.triggers.length,1); assert.equal(M2.PROPS.CLAVE,'prueba123'); assert.equal(e.respaldo.viejo,false);
  M2.post([]); assert.equal(M2.triggers.length,1);
  M2.ctx.respaldoDiario(); assert.equal(M2.archivos.length,1); assert(M2.post([]).estado.respaldo.ts>0);
  M2.exportaOk=false; assert.throws(()=>M2.ctx.respaldoDiario()); assert(/403/.test(M2.post([]).estado.respaldo.error));
  M2.PROPS.RESPALDO_TS=String(Date.now()-4*86400000); assert.equal(M2.post([]).estado.respaldo.viejo,true);
  M2.ctx.configurar && (M2.exportaOk=true, M2.ctx.configurar()); assert.equal(M2.triggers.length,1); assert.equal(M2.post([]).estado.respaldo.error,'');
});
t('Presupuesto de un mes: se guarda con año 2000, no se mezcla con los gastos y sigue a la categoría si la renombran', ()=>{
  M.LIBRO = sim.nuevoLibro(); const A=new Cel('Ana'), B=new Cel('Luis'); A.sync(); B.sync();
  const c=A.data.config.categorias.find(x=>x.n==='🛒 Mercado'), id='prs_202703_'+c.id, f=v=>({fecha:'2027-03-01',nombre:c.n,valor:v,quien:'',nota:'Presupuesto solo de marzo de 2027'});
  A.op({op:'create',id,anio:2000,mes:3,sec:'gastos',ref:{nombre:c.id},f:f(600000)}); B.op({op:'create',id,anio:2000,mes:3,sec:'gastos',ref:{nombre:c.id},f:f(650000)});
  A.sync(); B.sync(); A.op({op:'patch',id:c.id,sec:'categoria',f:{n:'🛒 Comida'}}); A.sync();
  const x=A.data.filas.filter(r=>r.id===id); assert.equal(x.length,1); assert.equal(x[0].valor,650000); assert.equal(x[0].anio,2000); assert.equal(x[0].nombre,'🛒 Comida');
  assert.equal(A.data.filas.filter(r=>r.anio===2027).length,144); M.LIBRO = sim.nuevoLibro();
});
console.log(`\n${ok} pruebas pasaron`);
