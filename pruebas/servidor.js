// Puente simulado por http (puerto 8766) para probar la app en el navegador
const http=require('http'), sim=require('./simulador.js'); let M=sim.crear(), caido=false; M.recargar('prueba123');
const D=()=>M.LIBRO.D;
http.createServer((q,r)=>{ let b=''; q.on('data',c=>b+=c); q.on('end',()=>{
  const env=(o,c)=>{ r.writeHead(c||200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'}); r.end(typeof o==='string'?o:JSON.stringify(o)); };
  if(q.url==='/exec') return caido?env({},500):env(M.crudo(b));
  if(q.url==='/reset'){ M=sim.crear(); M.recargar('prueba123'); caido=false; }
  else if(q.url==='/caer') caido=true; else if(q.url==='/levantar') caido=false;
  else if(q.url==='/quitar1') D().d.splice(5,1);
  else if(q.url==='/vaciar'){ for(let i=1;i<D().d.length;i++) D().d[i]=Array(15).fill(''); }
  else if(q.url.startsWith('/anio/')) M.LIBRO.aj.d[3][2]=Number(q.url.slice(6));
  else if(q.url==='/respaldo-viejo') M.PROPS.INICIO=String(Date.now()-5*86400000);
  env({vivas:D().d.slice(1).filter(x=>x[0]&&x[14]!==true).map(x=>x[0])}); }); }).listen(Number(process.env.PUERTO)||8766);
