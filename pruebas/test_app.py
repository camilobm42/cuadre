"""Prueba la app en un navegador real contra el puente simulado (datos inventados).
Uso: bash pruebas/revisar.sh   (necesita node, python con playwright y Chrome)"""
import asyncio, json, os, sys, urllib.request
from playwright.async_api import async_playwright
URL='https://script.google.com/macros/s/PRUEBA/exec'; APP='http://localhost:8765/index.html'; malas=[]
def ctl(p): return json.loads(urllib.request.urlopen(urllib.request.Request('http://localhost:8766'+p,data=b'{}',method='POST')).read())['vivas']
def ok(n,c,x=''):
    print(('✅ ' if c else '❌ ')+n+(f' ({x})' if x!='' and not c else ''))
    if not c: malas.append(n)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox']); errs=[]
    async def ctxn(**k):
        c=await b.new_context(locale='es-CO',viewport={'width':390,'height':844},**k)
        async def pu(route):
            try:
                r=await route.fetch(url='http://localhost:8766/exec',method='POST',post_data=route.request.post_data)
                await route.fulfill(response=r,headers={'content-type':'application/json','access-control-allow-origin':'*'})
            except Exception:
                try: await route.abort()
                except Exception: pass
        await c.route('https://script.google.com/**',pu); await c.route('https://fonts.g*/**',lambda r:r.abort()); return c
    async def pag(c):
        g=await c.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); await g.goto(APP); await g.wait_for_timeout(500); return g
    async def con(quien='Ana'):
        c=await ctxn(); g=await pag(c); await g.evaluate(f"conectar('{URL}','prueba123')"); await g.wait_for_timeout(1200)
        await g.evaluate(f"S.cfg.user='{quien}';guardar();cerrarSheet()"); await g.wait_for_timeout(400); return c,g
    gasto=lambda i,v=5000:"encolar({op:'create',id:'%s',mes:1,sec:'gastos',f:{fecha:'2027-01-03',nombre:'🛒 Mercado',valor:%d,quien:'Ana',nota:''}})"%(i,v)

    ctl('/reset'); c,g=await con(); ok('Conecta y trae los 144 movimientos',await g.evaluate("vistaTotal().length")==144)
    await g.evaluate("navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(()=>1)"); await g.wait_for_timeout(1200)
    await c.set_offline(True); abre=True
    try: await g.goto(APP)
    except Exception: abre=False
    await g.wait_for_timeout(500); ok('SIN INTERNET: la app abre',abre)
    ok('SIN INTERNET: muestra los datos',abre and await g.evaluate("vistaTotal().length")==144)
    if abre:
        await g.evaluate(gasto('off1')); await g.reload(); await g.wait_for_timeout(500)
        ok('SIN INTERNET: lo anotado sigue al cerrar y abrir',await g.evaluate("vistaTotal().some(r=>r.id==='off1')"))
        await c.set_offline(False); await g.evaluate("U.proximo=0;sincronizar(true)"); await g.wait_for_timeout(2000); ok('Vuelve la señal: sube solo','off1' in ctl('/ver'))
    await c.close()

    ctl('/reset'); c,a=await con(); q=await pag(c); await q.wait_for_timeout(800); ctl('/caer')
    await a.evaluate(gasto('tabA')); await q.wait_for_timeout(300); ok('Dos pestañas: la otra ve el gasto al instante',await q.evaluate("vistaTotal().some(r=>r.id==='tabA')"))
    await q.evaluate(gasto('tabB')); await a.close(); await q.evaluate("guardar()"); await q.close(); ctl('/levantar'); z=await pag(c); await z.wait_for_timeout(2500)
    v=ctl('/ver'); ok('Dos pestañas: no se pierde ningún gasto','tabA' in v and 'tabB' in v); ok('Dos pestañas: no se duplica',v.count('tabA')==1); await c.close()

    ctl('/reset'); c1,x=await con('Ana'); c2,y=await con('Luis')
    await x.evaluate("(()=>{const r=listas().deuda.find(d=>d.n==='Tarjeta Azul');formLista('deuda',r);$('#f-nombre').value='Tarjeta Roja';guardarLista()})()"); await x.wait_for_timeout(2200)
    await y.evaluate("encolar({op:'create',id:'abK',mes:1,sec:'cuotas',f:{pagado:true,nombre:'Tarjeta Azul',valor:300000,dia:3,nota:'Abono'}})"); await y.wait_for_timeout(2200)
    await x.evaluate("sincronizar(true)"); await x.wait_for_timeout(1200); s=await x.evaluate("deudasVista().find(d=>d.n==='Tarjeta Roja').debo"); ok('Renombrar deuda mientras otro abona: el saldo baja',s==9700000,s)
    await y.evaluate("encolar({op:'delete',id:'f2_0',mes:2,sec:'fijos'})"); await y.wait_for_timeout(2200); await x.evaluate("sincronizar(true)"); await x.wait_for_timeout(1000)
    ok('Borrar desde la app no dispara el aviso en el otro celular',not await x.evaluate("!!S.freno") and not await x.evaluate("vistaTotal().some(r=>r.id==='f2_0')"))
    antes=len(ctl('/ver')); ctl('/quitar1'); await x.evaluate("sincronizar(true)"); await x.wait_for_timeout(1500); ok('Se borra 1 sola fila del Excel: avisa',await x.evaluate("!!S.freno && S.freno.faltan===1"))
    await x.click('#sheet [data-q="0"]'); await x.wait_for_timeout(2500); ok('… y "Subir mi copia" la recupera',len(ctl('/ver'))==antes and not await x.evaluate("!!S.freno"))
    ctl('/vaciar'); await x.evaluate("sincronizar(true)"); await x.wait_for_timeout(1500); await x.click('#sheet [data-q="0"]'); await x.wait_for_timeout(5000); ok('Se borra todo el Excel: se recupera completo',len(ctl('/ver'))==antes,len(ctl('/ver')))
    await c2.close()

    await x.evaluate("encolar({op:'create',id:'malo',mes:0,sec:'gastos',f:{fecha:'',nombre:'Prueba',valor:9}})"); await x.wait_for_timeout(2200)
    ok('Cambio rechazado: no se pierde y avisa',await x.evaluate("S.rechazados.length")==1 and await x.locator('.alerta').count()==1)
    await x.click('.alerta'); await x.wait_for_timeout(400); 
    if len(sys.argv)>1: await x.screenshot(path=sys.argv[1]+'/rechazado.png')
    await x.click('[data-act=descartarRech]'); await x.wait_for_timeout(500); ok('… y se puede descartar',await x.evaluate("S.rechazados.length")==0 and await x.locator('.alerta').count()==0)
    ctl('/respaldo-viejo'); await x.evaluate("sincronizar(true)"); await x.wait_for_timeout(1200); ok('Respaldo nocturno caído: avisa',await x.locator('[data-act=verRespaldo]').count()==1)
    for w in (390,1440):
        await x.set_viewport_size({'width':w,'height':900})
        for t in ('mes','pagos','deudas','mas'): await x.evaluate(f"U.tab='{t}';U.sub=null;render()")
        for t in ('metas','cats','ings','ano','ajustes'): await x.evaluate(f"U.tab='mas';U.sub='{t}';render()"); await x.wait_for_timeout(60)
    await c1.close(); ok('Todas las pantallas sin errores',not errs,errs[:3]); await b.close()
  print(f'\n{"TODO BIEN" if not malas else str(len(malas))+" FALLAS"}'); sys.exit(1 if malas else 0)
asyncio.run(main())
