"""«Necesito este mes», «Por conseguir» y el presupuesto que se descuenta y se ajusta a mano. Datos inventados, con fecha fija del 10 de marzo de 2027.
Uso: CHROME=/ruta/a/chrome python3 pruebas/test_presupuesto.py"""
import asyncio, json
from playwright.async_api import async_playwright
from comun import CHROME, Entorno, Resultado
R = Resultado(); ok = R.ok
HOY = '2027-03-10T15:00:00Z'
PAGOS = 1790000 + 400000          # pagos fijos y cuotas de cada mes en los datos inventados
MERCADO = 500000                  # presupuesto de siempre de Mercado, la única categoría que se suma sola
CAT = "cfg().categorias.find(c=>c.n==='🛒 Mercado')"

async def abrir(e, b, errs, reset=True, quien='Ana', **k):
    if reset: e.reset()
    c = await e.contexto(b, **k); g = await c.new_page(); g.on('pageerror', lambda x: errs.append(str(x)))
    await g.clock.set_fixed_time(HOY); await g.goto(e.app); await e.conectar(g, quien); return c, g
async def mov(g, id, valor, sec='gastos', nombre='🛒 Mercado', mes=3):
    await g.evaluate("([id,v,sec,n,m])=>encolar({op:'create',id,mes:m,sec,f:{fecha:`2027-0${m}-05`,nombre:n,valor:v,quien:'Ana',nota:''}})", [id, valor, sec, nombre, mes])
async def cuenta(g, mes=3): return await g.evaluate(f"(()=>{{const n=necesito({mes});return [n.total,n.falta,n.sobra]}})()")
async def mercado(g): return await g.evaluate(f"Array.from({{length:12}},(_,i)=>presDe({CAT},i+1)/1000)")
async def ajustar(g, mes, valor, adelante=False):
    await g.evaluate(f"formPres({CAT},{mes})"); await g.wait_for_timeout(350)
    await g.fill('#f-valor', str(valor))
    if adelante: await g.click('#sheet [data-group=rep] [data-v=sig]')
    await g.click('[data-act=guardarPres]'); await g.wait_for_timeout(400)
async def subir(g):
    for _ in range(20):
        if not await g.evaluate('S.outbox.length'): return
        await g.evaluate('U.proximo=0;sincronizar(true)'); await g.wait_for_timeout(250)

async def el_mes(e, b, errs):
    c, g = await abrir(e, b, errs)
    ok('Mes sin gastos: pagos + presupuesto de mercado, todo por conseguir', await cuenta(g) == [PAGOS+MERCADO, PAGOS+MERCADO, 0], await cuenta(g))
    ok('… y lo que se paga con pagos fijos (servicios, arriendo) no se suma dos veces', await g.evaluate("presSumadas(3).map(x=>x.c.n).join()") == '🛒 Mercado')
    await mov(g, 'i1', 1000000, 'ingresos', '💼 Salario'); antes = [PAGOS+MERCADO, PAGOS+MERCADO-1000000, 0]
    ok('Entra plata: baja lo que falta por conseguir', await cuenta(g) == antes)
    # se anota como lo hace una persona, con los botones
    await g.click('[data-act=fab]'); await g.click('#sheet [data-act=nuevoMov][data-v=gastos]'); await g.wait_for_timeout(500)
    await g.fill('#f-valor', '200000'); await g.click('#sheet .cg[data-v="🛒 Mercado"]'); await g.click('[data-act=guardarMov]'); await g.wait_for_timeout(300)
    ok('Gasto parcial: se descuenta del presupuesto y lo necesario no cambia', await cuenta(g) == antes, await cuenta(g))
    ok('… y avisa cuánto queda', 'Quedan $300.000 en Mercado' in await g.inner_text('#toasts'), await g.inner_text('#toasts'))
    await g.evaluate("togglePago('f3_0')")
    ok('Pago hecho: no se vuelve a contar', await cuenta(g) == antes)
    ok('… y cuadra con lo disponible', await g.evaluate("(()=>{const n=necesito(3);return n.R.falta+n.reserva-n.R.disp===n.falta})()"))
    await g.wait_for_timeout(400); await g.click('[data-act=fab]'); await g.click('#sheet [data-act=nuevoMov][data-v=gastos]'); await g.wait_for_timeout(500)
    await g.fill('#f-valor', '380000'); await g.click('#sheet .cg[data-v="🛒 Mercado"]'); await g.click('[data-act=guardarMov]'); await g.wait_for_timeout(300)
    ok('Categoría pasada: cuenta lo gastado de verdad', await cuenta(g) == [PAGOS+580000, PAGOS+580000-1000000, 0], await cuenta(g))
    t = await g.inner_text('[data-sec=presMes]'); ok('… se ve «Te pasaste $80.000» en el mes', 'Te pasaste $80.000' in t.replace('\xa0', ' '), t)
    ok('… y nada se ajusta solo', await mercado(g) == [500]*12)
    await g.click('#toasts button'); await g.wait_for_timeout(400)
    ok('… el botón Ajustar del aviso abre el ajuste', 'Mercado en marzo' in await g.inner_text('#sheet h3'))
    await g.click('#sheet [data-act=ponPres]'); await g.click('[data-act=guardarPres]'); await g.wait_for_timeout(400)
    ok('Ajustar a mano solo marzo: los otros meses siguen igual', await mercado(g) == [500, 500, 580] + [500]*9, await mercado(g))
    await mov(g, 'b1', 50000, nombre='💅 Belleza')
    ok('Gasto en una categoría sin presupuesto: también cuenta', await cuenta(g) == [PAGOS+630000, PAGOS+630000-1000000, 0])
    await mov(g, 'i2', 4000000, 'ingresos', '💼 Salario')
    ok('Entra más de lo necesario: por conseguir queda en cero y dice cuánto sobra', await cuenta(g) == [PAGOS+630000, 0, 5000000-PAGOS-630000] and 'Te sobran' in await g.inner_text('.nec'))
    await mov(g, 'a1', 1000000, 'ahorro', '✈️ Viaje')
    ok('Lo ahorrado no se cuenta como disponible', (await cuenta(g))[2] == 4000000-PAGOS-630000)
    await g.click('[data-act=mesNext]'); await g.wait_for_timeout(300)
    ok('Cambio de mes: abril empieza limpio', await cuenta(g, 4) == [PAGOS+MERCADO, PAGOS+MERCADO, 0] and 'abril' in await g.inner_text('.nec'))
    await mov(g, 'f1', 300000, mes=2); await g.click('[data-act=mesPrev]'); await g.wait_for_timeout(200); await g.click('[data-act=mesPrev]'); await g.wait_for_timeout(300)
    ok('Mes pasado: no reserva lo que sobró del presupuesto', await cuenta(g, 2) == [PAGOS+300000, PAGOS+300000, 0] and 'Necesité en febrero' in await g.inner_text('.nec'), await cuenta(g, 2))
    await g.click('.nec'); await g.wait_for_timeout(400); await g.click('#sheet [data-act=sumarCat]'); await g.wait_for_timeout(300)
    ok('Sumar Transporte desde las cuentas: entra en todos los meses', await cuenta(g, 4) == [PAGOS+MERCADO+100000, PAGOS+MERCADO+100000, 0], await cuenta(g, 4))
    await subir(g); ok('Todo sube y la base no rechaza nada', await g.evaluate('S.outbox.length+S.rechazados.length') == 0)
    await c.close()

async def historia(e, b, errs):
    c, g = await abrir(e, b, errs)
    await ajustar(g, 4, 700000, True); ok('De abril en adelante: los meses anteriores conservan el suyo', await mercado(g) == [500]*3 + [700]*9, await mercado(g))
    await ajustar(g, 6, 800000, True); ok('Otro cambio en junio: abril y mayo quedan como estaban', await mercado(g) == [500]*3 + [700]*2 + [800]*7, await mercado(g))
    await ajustar(g, 2, 550000, True); ok('Corregir desde febrero: vale para todos los siguientes', await mercado(g) == [500] + [550]*11, await mercado(g))
    await ajustar(g, 5, 0); ok('Un mes en cero', await mercado(g) == [500] + [550]*3 + [0] + [550]*7)
    await g.evaluate(f"formPres({CAT},5)"); await g.wait_for_timeout(350); await g.click('[data-act=quitarSolo]'); await g.wait_for_timeout(350)
    ok('… y volver al de siempre', await mercado(g) == [500] + [550]*11)
    await g.evaluate(f"formLista('categoria',{CAT})"); await g.wait_for_timeout(350); await g.fill('#f-m1', '650000'); await g.click('[data-act=guardarLista]'); await g.wait_for_timeout(400)
    ok('Cambiarlo en Categorías también conserva los meses anteriores', await mercado(g) == [500, 550] + [650]*10, await mercado(g))
    await subir(g); ok('Después de subir queda igual', await mercado(g) == [500, 550] + [650]*10)
    ok('Los presupuestos guardados no se cuentan como gastos', await g.evaluate("resumen(1).dia+resumen(2).dia+porCategoria(1).length") == 0)
    ok('… y en la copia salen como «Presupuesto»', 'Presupuesto;2027;Enero' in await g.evaluate("armarCopia()[1].text()"))
    await g.evaluate(f"formLista('categoria',{CAT})"); await g.wait_for_timeout(350); await g.fill('#f-nombre', 'Comida'); await g.click('[data-act=guardarLista]'); await g.wait_for_timeout(400); await subir(g)
    ok('Renombrar la categoría no pierde sus presupuestos', await g.evaluate("[1,2,3].map(m=>presDe(cfg().categorias.find(c=>c.n==='🛒 Comida'),m)/1000).join()") == '500,550,650')
    await g.click('.nav [data-v=mes]'); await g.click('[data-act=compararPres]'); await g.wait_for_timeout(300)
    ok('Comparar mes a mes: 12 meses', await g.locator('.cmp').count() == 12)
    await g.click('[data-act=volver]'); ok('… y volver regresa al mes', await g.evaluate('U.tab') == 'mes'); await c.close()

async def sin_internet(e, b, errs):
    c, g = await abrir(e, b, errs)
    await g.evaluate("navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(()=>1)"); await g.wait_for_timeout(1200)
    await c.set_offline(True); await g.goto(e.app); await g.wait_for_timeout(500)
    ok('SIN INTERNET: muestra lo que necesito', await cuenta(g) == [PAGOS+MERCADO, PAGOS+MERCADO, 0])
    await mov(g, 'off', 560000); await ajustar(g, 3, 600000); await g.reload(); await g.wait_for_timeout(500)
    ok('SIN INTERNET: gasto y ajuste siguen al cerrar y abrir', await mercado(g) == [500, 500, 600] + [500]*9 and (await cuenta(g))[0] == PAGOS+600000)
    # la otra persona, con internet, cambia el de siempre
    c2, h = await abrir(e, b, errs, reset=False, quien='Luis'); await ajustar(h, 3, 520000, True); await subir(h)
    await c.set_offline(False); await subir(g); await g.evaluate('sincronizar(true)'); await g.wait_for_timeout(400); await h.evaluate('sincronizar(true)'); await h.wait_for_timeout(400)
    ok('Vuelve la señal: los dos celulares quedan iguales', await mercado(g) == await mercado(h) == [500, 500, 600] + [520]*9 and await cuenta(g) == await cuenta(h), [await mercado(g), await mercado(h)])
    v = e.ctl('/ver'); ok('… sin filas repetidas', len(v) == len(set(v))); await c2.close(); await c.close()

async def actualizar_y_velocidad(e, b, errs):
    c, g = await abrir(e, b, errs)
    viejo = await g.evaluate('localStorage.getItem(LS)'); await c.close()
    c = await e.contexto(b); await c.add_init_script(f"if(!localStorage.getItem('finfam_v1')) localStorage.setItem('finfam_v1', {json.dumps(viejo)})")
    g = await c.new_page(); g.on('pageerror', lambda x: errs.append(str(x))); await g.clock.set_fixed_time(HOY); await g.goto(e.app); await g.wait_for_timeout(500)
    ok('Actualizar desde 1.6.1 con datos guardados: calcula sin pedir nada', await cuenta(g) == [PAGOS+MERCADO, PAGOS+MERCADO, 0])
    # azar: necesito = pagos + el mayor entre presupuesto y gasto de lo sumado + el resto de gastos
    igual = await g.evaluate("""()=>{ let s=7; const rnd=()=>(s=(s*16807)%2147483647)/2147483647, cs=cfg().categorias, base=S.data.filas; sincronizar=async()=>false; S.demo=true;
      for(let k=0;k<200;k++){ S.data.filas=base.map(r=>({...r,pagado:rnd()>.5}));
        for(let i=0;i<12;i++) S.data.filas.push({id:'z'+i,anio:2027,mes:3,sec:['gastos','ingresos','ahorro'][Math.floor(rnd()*3)],fecha:'2027-03-02',nombre:cs[Math.floor(rnd()*cs.length)].n,valor:Math.floor(rnd()*6e5)});
        S.data.filas.push({id:idPres('s',cs[2].id,3),anio:2000,mes:3,sec:'gastos',nombre:cs[2].n,valor:Math.floor(rnd()*9e5)}); invalidar();
        const F=S.data.filas.filter(r=>r.anio===2027&&r.mes===3), t=(q)=>F.filter(q).reduce((a,r)=>a+r.valor,0);
        let esp=t(r=>r.sec==='fijos'||r.sec==='cuotas'); cs.forEach(c=>{ const g=t(r=>r.sec==='gastos'&&r.nombre===c.n), f=t(r=>r.sec==='fijos'&&r.cat===c.n); esp += seSuma(c) ? Math.max(presDe(c,3)-f,g) : g; });
        const n=necesito(3), falta=Math.max(0,esp-t(r=>r.sec==='ingresos')+t(r=>r.sec==='ahorro')); if(n.total!==esp||n.falta!==falta) return [k,n.total,esp,n.falta,falta]; }
      S.data.filas=base; invalidar(); return true; }""")
    ok('200 meses al azar: cada peso entra una sola vez', igual is True, igual)
    ms = await g.evaluate("""()=>{ for(let i=0;i<6000;i++) S.data.filas.push({id:'v'+i,anio:2027,mes:1+i%12,sec:'gastos',fecha:'2027-01-01',nombre:'🛒 Mercado',valor:9000,quien:'Ana',nota:''});
      const med=f=>{ const t=[]; for(let i=0;i<25;i++){ invalidar(); const a=performance.now.call(performance); f(); t.push(performance.now()-a); } return t.sort((x,y)=>x-y)[12]; };
      return [med(()=>{U.tab='mes';U.sub=null;render()}), med(()=>{U.tab='mas';U.sub='comp';render()})]; }""")
    print('   Con 6.000 gastos: el mes se dibuja en %.0f ms y la comparación en %.0f ms (en PC)' % tuple(ms)); ok('Rápida con 6.000 gastos (menos de 100 ms)', max(ms) < 100, ms)
    await c.close()

async def main():
    errs = []
    with Entorno() as e:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
            for f in (el_mes, historia, sin_internet, actualizar_y_velocidad): await f(e, b, errs)
            await b.close()
    ok('Sin errores en la app', not errs, errs[:3]); R.salir()
asyncio.run(main())
