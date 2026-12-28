"""Busca textos cortados, solapes, botones tapados y desplazamiento horizontal en todas las pantallas y formularios.
Usa nombres largos y valores de nueve cifras inventados.  Uso: python3 pruebas/test_pantallas.py [carpeta para capturas]"""
import asyncio, sys
from playwright.async_api import async_playwright
from comun import CHROME, Entorno, Resultado
ANCHOS = [320, 375, 390, 430, 768, 1440]
R = Resultado()
INCOMODOS = """(()=>{
  const L='Supermercado y elementos de aseo del hogar', ops=[], m=mesActual();
  [['gastos','🛒 '+L],['ingresos','💼 Salario mensual de la empresa'],['ahorro','✈️ Viaje']].forEach(([sec,nombre],k)=>{ for(let i=0;i<4;i++)
    ops.push({op:'create',id:sec+i,mes:m,sec,f:{fecha:fechaDefault(m),nombre,valor:987654321-i,quien:'Ana',nota:'Nota larga para revisar que no se salga de la tarjeta ni tape nada'}}); });
  ops.push({op:'create',id:'fijoL',mes:m,sec:'fijos',f:{pagado:false,nombre:'Administración del conjunto residencial y parqueadero',valor:987654321,dia:28,cat:'🏠 Vivienda'}});
  ops.push({op:'create',id:'deudaL',sec:'deuda',f:{n:'Crédito hipotecario del apartamento familiar',inicial:987654321,interes:0.0185,cuota:123456789}});
  ops.push({op:'create',id:'metaL',sec:'meta',f:{n:'🏖️ Vacaciones de toda la familia en la playa',objetivo:987654321,fecha:'2027-12-01',tenia:123456789}});
  ops.push({op:'create',id:'catL',sec:'categoria',f:{n:'🛒 '+L,p:987654321,t:'Necesidad'}});
  encolar(ops); })()"""
REVISAR = r"""()=>{
  const malos=[], hoja=document.querySelector('#sheet.on'), raiz=hoja||document.querySelector('#app');
  const visible=e=>{ const r=e.getBoundingClientRect(), s=getComputedStyle(e); return r.width>0 && r.height>0 && s.visibility!=='hidden' && s.opacity!=='0'; };
  const q=e=>(e.dataset&&e.dataset.act?'['+e.dataset.act+'] ':'')+(e.className&&e.className.baseVal===undefined?'.'+String(e.className).trim().replace(/\s+/g,'.')+' ':'')+(e.textContent||e.placeholder||'').trim().slice(0,30);
  if(document.documentElement.scrollWidth>innerWidth+1) malos.push('desplazamiento horizontal: '+document.documentElement.scrollWidth);
  // textos: cajas de las letras, no del elemento. Lo que se recorta a propósito con "…" cuenta solo en su parte visible
  const textos=[]; const w=document.createTreeWalker(raiz,NodeFilter.SHOW_TEXT);
  while(w.nextNode()){ const n=w.currentNode, p=n.parentElement; if(!n.textContent.trim()||!visible(p)||p.closest('script,style,svg,.nav,.pie')) continue;
    const g=document.createRange(); g.selectNodeContents(n);
    for(const c of g.getClientRects()){ if(c.width<1) continue;
      const r={left:c.left,right:c.right,top:c.top,bottom:c.bottom}, v={...r};
      for(let a=p;a&&a!==raiz;a=a.parentElement){ const s=getComputedStyle(a); if(s.overflowX!=='visible'){ const k=a.getBoundingClientRect();
        v.left=Math.max(v.left,k.left); v.right=Math.min(v.right,k.right); v.top=Math.max(v.top,k.top); v.bottom=Math.min(v.bottom,k.bottom); } }
      if(v.right-v.left<1||v.bottom-v.top<1) continue; textos.push({r:v,p});
      let desliza=false; for(let a=p;a&&a!==document.body;a=a.parentElement) if(/auto|scroll/.test(getComputedStyle(a).overflowX)&&a.scrollWidth>a.clientWidth+1) desliza=true;
      const puntos=[...(function*(){for(let a=p;a&&a!==raiz;a=a.parentElement) yield a})()].some(a=>getComputedStyle(a).textOverflow==='ellipsis'||getComputedStyle(a).webkitLineClamp!=='none');
      if(desliza||puntos) continue;
      if(r.left<-1||r.right>innerWidth+1) malos.push('fuera de la pantalla: '+q(p));
      for(let a=p;a&&a!==raiz;a=a.parentElement){ if(getComputedStyle(a).overflowX==='hidden'){ const c=a.getBoundingClientRect(); if(r.right>c.right+1||r.left<c.left-1) malos.push('cortado: '+q(p)); } } } }
  for(let i=0;i<textos.length;i++) for(let j=i+1;j<textos.length;j++){ const a=textos[i],b=textos[j]; if(a.p===b.p) continue;
    const x=Math.min(a.r.right,b.r.right)-Math.max(a.r.left,b.r.left), y=Math.min(a.r.bottom,b.r.bottom)-Math.max(a.r.top,b.r.top);
    if(x>2&&y>5) malos.push('encimados: '+q(a.p)+' / '+q(b.p)); }
  // botones: al llevarlos al centro, el toque les llega a ellos
  const y0=scrollY, h0=hoja?hoja.scrollTop:0;
  for(const e of raiz.querySelectorAll('button:not([disabled]),input:not([type=hidden])')){ if(!visible(e)) continue;
    e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}); const r=e.getBoundingClientRect(), t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    if(!t||!(e===t||e.contains(t)||t.closest('label')?.contains(e))) malos.push('tapado: '+q(e)+' por '+(t?q(t):'nada')); }
  scrollTo({top:y0,behavior:'instant'}); if(hoja) hoja.scrollTop=h0;
  return [...new Set(malos)]; }"""
PANTALLAS = [(t, f"U.tab='{t}';U.sub=null;U.verTodo=true;U.verCats=true;render()") for t in ('mes', 'pagos', 'deudas', 'mas')] + \
            [(s, f"U.tab='mas';U.sub='{s}';render()") for s in ('metas', 'cats', 'ings', 'ano', 'comp', 'ajustes')]
FORMULARIOS = [('anotar', 'menuAnotar()'), ('gasto', "formMov('gastos')"), ('editar gasto', "formMov('gastos',vista().find(r=>r.id==='gastos0'))"),
               ('ingreso', "formMov('ingresos')"), ('ahorro', "formMov('ahorro')"), ('pago fijo', "formPago('fijos')"), ('cuota', "formPago('cuotas')"),
               ('deuda', "formLista('deuda',listas().deuda.find(d=>d.id==='deudaL'))"), ('meta', "formLista('meta',listas().meta.find(d=>d.id==='metaL'))"),
               ('categoría', "formLista('categoria',listas().categoria.find(d=>d.id==='catL'))"), ('conexión', 'formConexion()'), ('copia', 'menuCopia()'),
               ('lo que necesito', 'verNecesito()'), ('ajustar presupuesto', "formPres(cfg().categorias.find(c=>c.id==='catL'),mesActual())"),
               ('cambio de año', 'explicarAnio()'),
               ('enlace nuevo', "confirmarEnlace('https://script.google.com/macros/s/OTRO/exec','x')")]
async def main():
    errs = []; carpeta = sys.argv[1] if len(sys.argv) > 1 else None
    with Entorno() as e:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
            async def ancho_(w):
                c = await e.contexto(b, w, 900 if w > 600 else 700, reduced_motion='reduce'); g = await e.pagina(c, errs); await e.conectar(g)
                await g.evaluate("conectar=null; sincronizar=async()=>false")   # los datos incómodos se quedan en el navegador
                await g.evaluate(INCOMODOS); malos = []
                async def mirar(nombre):
                    await g.wait_for_timeout(700)
                    if carpeta: await g.screenshot(path=f'{carpeta}/{w}-{nombre}.png', full_page=not await g.evaluate("!!document.querySelector('#sheet.on')"))
                    malos.extend(f'{nombre}: {m}' for m in await g.evaluate(REVISAR))
                await g.evaluate("toast=()=>{}; document.querySelector('#toasts').innerHTML=''")
                for n, js in PANTALLAS: await g.evaluate(js); await mirar(n)
                await g.evaluate("U.tab='mes';U.sub=null;render()")
                for n, js in FORMULARIOS: await g.evaluate(f'void {js}'); await mirar(n); await g.evaluate('cerrarSheet()'); await g.wait_for_timeout(350)
                await g.evaluate("S.data.anio=2020;U.tab='mes';U.sub=null;invalidar();render()"); await mirar('aviso de año')
                await c.close(); return w, malos
            for w, malos in await asyncio.gather(*map(ancho_, ANCHOS)):
                R.ok(f'{w} px: {len(PANTALLAS)+1} pantallas y {len(FORMULARIOS)} formularios bien', not malos, ''.join('\n     - ' + m for m in malos[:40]))
            await b.close()
    R.ok('Sin errores en la app', not errs, errs[:3]); R.salir()
asyncio.run(main())
