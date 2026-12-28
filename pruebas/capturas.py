"""Capturas para mostrar el cambio, con datos inventados. Rama temporal de pruebas; no va en la app."""
import asyncio, sys
from playwright.async_api import async_playwright
from comun import CHROME, Entorno
D=sys.argv[1]; HOY='2027-03-18T15:00:00Z'
DATOS="""(()=>{ const ops=[], g=(m,d,n,v,nota,sec='gastos',q='Ana')=>ops.push({op:'create',id:uid(),mes:m,sec,f:{fecha:`2027-0${m}-${pad(d)}`,nombre:n,valor:v,quien:q,nota}});
 [[1,452000,88000],[2,531000,104000]].forEach(([m,a,b])=>{ g(m,8,'🛒 Mercado',a,'Plaza'); g(m,12,'🚗 Transporte',b,'Gasolina','gastos','Luis'); g(m,1,'💼 Salario',3200000,'Quincena','ingresos'); });
 g(3,1,'💼 Salario',1500000,'Quincena','ingresos'); g(3,3,'🛒 Mercado',310000,'Plaza'); g(3,12,'🛒 Mercado',268000,'Tienda','gastos','Luis'); g(3,9,'🚗 Transporte',62000,'Gasolina','gastos','Luis'); g(3,14,'💅 Belleza',35000,'Corte');
 encolar(ops); encolar(vista().filter(r=>(r.sec==='fijos'||r.sec==='cuotas')&&(r.mes<3||(r.mes===3&&Number(r.dia)<=15))).map(r=>({op:'patch',id:r.id,mes:r.mes,sec:r.sec,f:{pagado:true}})));
 encolar(opPres('c',cfg().categorias.find(c=>c.n==='🚗 Transporte'),3,1)); toast=()=>{}; document.querySelector('#toasts').innerHTML=''; })()"""
async def main():
    with Entorno() as e:
        async with async_playwright() as p:
            b=await p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
            for nom,w,h,esc in (('celular',390,844,2),('pc',1440,900,1)):
                e.reset(); c=await e.contexto(b,w,h,device_scale_factor=esc,reduced_motion='reduce'); 
                await c.unroute('https://fonts.g*/**'); g=await c.new_page(); await g.clock.set_fixed_time(HOY); await g.goto(e.app); await e.conectar(g); await g.evaluate(DATOS)
                await g.wait_for_timeout(2500); await g.evaluate("sincronizar=async()=>false;U.tab='mes';U.mes=3;U.sub=null;scrollTo(0,0);render()")
                async def foto(n,full=False): await g.wait_for_timeout(900); await g.screenshot(path=f'{D}/{nom}-{n}.jpg',full_page=full,type='jpeg',quality=72)
                await foto('1-mes'); await foto('1-mes-completo',True)
                await g.evaluate('verNecesito()'); await foto('2-cuentas'); await g.evaluate('cerrarSheet()'); await g.wait_for_timeout(400)
                await g.evaluate("formPres(cfg().categorias.find(c=>c.n==='🛒 Mercado'),3)"); await foto('3-ajustar'); await g.evaluate('cerrarSheet()'); await g.wait_for_timeout(400)
                await g.evaluate("U.tab='mas';U.sub='comp';U.comp=cfg().categorias.find(c=>c.n==='🛒 Mercado').id;render()"); await foto('4-comparar',True)
                await g.evaluate("U.tab='mas';U.sub=null;render()"); await foto('5-mas')
                await g.evaluate("encolar({op:'create',id:'x1',mes:3,sec:'ingresos',f:{fecha:'2027-03-16',nombre:'🌿 Ventas',valor:2500000,quien:'Ana',nota:''}});U.tab='mes';U.sub=null;render();scrollTo(0,0)"); await foto('6-ya-alcanza')
                await c.close()
            await b.close()
asyncio.run(main())
