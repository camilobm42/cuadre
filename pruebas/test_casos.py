"""Enlaces de conexión, cambio de año, restaurar copias y actualizar desde la versión anterior.
Datos inventados.  Uso: CHROME=/ruta/a/chrome python3 pruebas/test_casos.py"""
import asyncio, base64, json
from playwright.async_api import async_playwright
from comun import CHROME, OTRO, PRUEBA, Entorno, Resultado
R = Resultado(); ok = R.ok
def enlace(url, clave='prueba123'): return '#c=' + base64.b64encode(json.dumps({'u': url, 'k': clave}).encode()).decode()
def gasto(id, valor=5000, fecha='2027-01-03'):
    return "encolar({op:'create',id:'%s',mes:1,sec:'gastos',f:{fecha:'%s',nombre:'🛒 Mercado',valor:%d,quien:'Ana',nota:''}})" % (id, fecha, valor)
TITULO = "document.querySelector('#sheet.on h3')?.textContent || ''"

async def enlaces(e, b, errs):
    async def con_pendiente():
        e.reset(); c = await e.contexto(b); g = await e.pagina(c, errs); await e.conectar(g)
        e.ctl('/caer'); await g.evaluate(gasto('pend')); await g.wait_for_timeout(1200); await g.close(); return c
    tiene = "S.outbox.some(o=>o.id==='pend') && JSON.parse(localStorage.getItem(LS)).outbox.some(o=>o.id==='pend')"

    c = await con_pendiente(); g = await e.pagina(c, errs, enlace(OTRO)); await g.wait_for_timeout(600)
    ok('Enlace de otro puente: pregunta antes de cambiar', '¿Cambiar de base de datos?' in await g.evaluate(TITULO))
    ok('… y mientras tanto no cambia nada', await g.evaluate(f"S.cfg.url==='{PRUEBA}' && {tiene}"))
    ok('… y la clave no queda a la vista en la dirección', '#c=' not in g.url)
    await g.click('#sheet [data-q="0"]'); await g.wait_for_timeout(500)
    ok('Si dice que no: sigue la conexión y el gasto sin subir', await g.evaluate(f"S.cfg.url==='{PRUEBA}' && {tiene}"))
    await c.close()

    c = await con_pendiente(); g = await e.pagina(c, errs, enlace(OTRO)); await g.wait_for_timeout(600)
    await g.click('#sheet [data-q="1"]'); await g.wait_for_timeout(2500)
    ok('Si dice que sí: cambia y sube el gasto pendiente', await g.evaluate(f"S.cfg.url==='{OTRO}'") and 'pend' in e.ctl('/ver', 'OTRO'))
    await c.close()

    c = await con_pendiente(); e.ctl('/caer', 'OTRO'); g = await e.pagina(c, errs, enlace(OTRO)); await g.wait_for_timeout(600)
    await g.click('#sheet [data-q="1"]'); await g.wait_for_timeout(1200)
    ok('Si el puente nuevo no responde: todo sigue como estaba', await g.evaluate(f"S.cfg.url==='{PRUEBA}' && {tiene}"))
    await g.close(); g = await e.pagina(c, errs, enlace(PRUEBA)); await g.wait_for_timeout(600)
    ok('Enlace de la misma conexión: no molesta', await g.evaluate(TITULO) == '')
    await g.close(); g = await e.pagina(c, errs, enlace(PRUEBA, 'otra-clave')); await g.wait_for_timeout(600)
    ok('Mismo puente con otra clave: pregunta', '¿Cambiar la clave guardada?' in await g.evaluate(TITULO))
    await c.close()

    e.reset(); c = await e.contexto(b); g = await e.pagina(c, errs, enlace(PRUEBA)); await g.wait_for_timeout(1500)
    ok('Celular nuevo: el enlace conecta directo', await g.evaluate(f"S.cfg.url==='{PRUEBA}' && vistaTotal().length===144"))
    await c.close()

async def cambio_de_anio(e, b, errs):
    async def a_las(hora, anio_excel):
        e.reset(); e.ctl(f'/anio/{anio_excel}'); c = await e.contexto(b)
        g = await c.new_page(); g.on('pageerror', lambda x: errs.append(str(x)))
        await g.clock.set_fixed_time(hora); await g.goto(e.app); await e.conectar(g); return c, g
    # 9 p. m. en Bogotá del 31 de diciembre ya es 1 de enero en hora universal
    c, g = await a_las('2028-01-01T02:00:00Z', 2027)
    ok('31 de diciembre, 9 p. m.: sigue siendo diciembre de 2027', await g.evaluate("[mesActual(),fechaDefault(12)].join()") == '12,2027-12-31')
    await g.evaluate("encolar({op:'create',id:'dic31',mes:12,sec:'gastos',f:{fecha:fechaDefault(12),nombre:'🛒 Mercado',valor:1000,quien:'Ana',nota:''}})")
    await g.wait_for_timeout(1800); subio = 'dic31' in e.ctl('/ver')
    ok('… y el 31 no sale el aviso de cambio de año', await g.locator('[data-act=verAnio]').count() == 0)
    await g.clock.set_fixed_time('2028-01-01T05:01:00Z'); await g.evaluate('render()')
    ok('1 de enero con el Excel en 2027: avisa', 'el Excel sigue en 2027' in await g.evaluate("document.querySelector('[data-act=verAnio]')?.textContent || ''"))
    await g.click('[data-act=verAnio]'); await g.wait_for_timeout(400)
    ok('… y explica qué hacer', await g.evaluate(TITULO) == 'Falta pasar a 2028')
    await g.click('#sheet [data-q="0"]'); await g.wait_for_timeout(400); await g.evaluate('menuAnotar()'); await g.wait_for_timeout(300)
    ok('… y al anotar dice en qué año queda', 'Diciembre de 2027, no de 2028' in await g.evaluate("document.querySelector('#sheet').textContent"))
    await g.evaluate('cerrarSheet()'); await g.wait_for_timeout(350)
    e.ctl('/anio/2028'); await g.clock.set_fixed_time('2028-01-01T15:00:00Z')
    await g.evaluate('sincronizar(true)'); await g.wait_for_timeout(1000)
    ok('1 de enero con el año nuevo en el Excel: abre enero de 2028', await g.evaluate("[anio(),mesActual(),fechaDefault(1)].join()") == '2028,1,2028-01-01')
    ok('… y el aviso desaparece', await g.locator('[data-act=verAnio]').count() == 0)
    ok('… lo de 2027 no se pierde ni se mezcla', subio and await g.evaluate("vistaTotal().find(r=>r.id==='dic31')?.anio===2027 && !vista().some(r=>r.id==='dic31')"))
    await g.evaluate("encolar({op:'create',id:'ene1',mes:1,sec:'gastos',f:{fecha:fechaDefault(1),nombre:'🛒 Mercado',valor:1000,quien:'Ana',nota:''}})")
    await g.wait_for_timeout(1800)
    ok('… y lo nuevo queda en 2028', 'ene1' in e.ctl('/ver') and await g.evaluate("S.outbox.length===0 && vista().some(r=>r.id==='ene1' && r.anio===2028)"))
    await c.close()

async def restaurar(e, b, errs):
    e.reset(); c = await e.contexto(b); g = await e.pagina(c, errs); await e.conectar(g)
    e.ctl('/caer'); await g.evaluate(gasto('enCopia')); await g.wait_for_timeout(300)
    copia = await g.evaluate("armarCopia()[0].text()"); e.ctl('/levantar')
    await g.evaluate("U.proximo=0;sincronizar(true)"); await g.wait_for_timeout(1500)
    await g.evaluate("encolar({op:'delete',id:'f2_0',mes:2,sec:'fijos'})")
    await g.evaluate("encolar({op:'patch',id:'f3_0',mes:3,sec:'fijos',f:{valor:777}})")
    await g.evaluate(gasto('nuevo')); await g.wait_for_timeout(2000)
    async def con_archivo(texto):
        await g.evaluate("U.tab='mas';U.sub='ajustes';render()")
        async with g.expect_file_chooser() as fc: await g.click('[data-act=restaurarArchivo]')
        await (await fc.value).set_files({'name': 'copia.json', 'mimeType': 'application/json', 'buffer': texto.encode()}); await g.wait_for_timeout(600)
    unicos = lambda ids: len(ids) == len(set(ids))
    await con_archivo('{"app":"otra"}'); ok('Archivo que no es una copia: no cambia nada', await g.evaluate("S.outbox.length===0") and await g.evaluate(TITULO) == '')
    await con_archivo(copia); await g.click('#sheet [data-q="0"]'); await g.wait_for_timeout(2500); v = e.ctl('/ver')
    ok('Recuperar lo que falta: vuelve lo borrado y queda lo nuevo', 'f2_0' in v and 'nuevo' in v and 'enCopia' in v)
    ok('… sin duplicar nada ni pisar lo cambiado', unicos(v) and len(v) == 146 and await g.evaluate("vistaTotal().find(r=>r.id==='f3_0').valor") == 777, len(v))
    await con_archivo(copia); await g.click('#sheet [data-q="1"]'); await g.wait_for_timeout(500); await g.click('#sheet [data-q="0"]'); await g.wait_for_timeout(2500); v = e.ctl('/ver')
    ok('Dejar exacto como la copia: queda igual', 'nuevo' not in v and unicos(v) and len(v) == 145 and await g.evaluate("vistaTotal().find(r=>r.id==='f3_0').valor") == 1000000, len(v))
    ok('… y antes guarda en el celular cómo estaba', await g.evaluate("IDB.todas().then(t=>t.some(x=>x.motivo==='antes de restaurar' && JSON.stringify(x.data).includes('\"nuevo\"')))"))
    await c.close()

async def actualizar(e, b, errs):
    e.reset(); c = await e.contexto(b); g = await e.pagina(c, errs); await e.conectar(g)
    e.ctl('/caer'); await g.evaluate(gasto('viejo')); await g.wait_for_timeout(300)
    # así guardaba la versión 1.5.2: sin "rechazados" y con el estado que devolvía el puente anterior
    viejo = await g.evaluate("(()=>{const x=JSON.parse(localStorage.getItem(LS)); delete x.rechazados; delete x.freno; delete x.data.borradas; delete x.data.respaldo; x.outbox.forEach(o=>delete o.ref); return JSON.stringify(x)})()")
    await g.close(); await c.close(); c = await e.contexto(b)
    await c.add_init_script(f"if(!localStorage.getItem('finfam_v1')) localStorage.setItem('finfam_v1', {json.dumps(viejo)})")
    g = await e.pagina(c, errs)
    ok('Actualizar desde 1.5.2: conserva datos, conexión y pendientes', await g.evaluate(f"S.cfg.url==='{PRUEBA}' && S.cfg.user==='Ana' && vistaTotal().length===145 && S.outbox.length===1"))
    e.ctl('/levantar'); await g.evaluate("U.proximo=0;sincronizar(true)"); await g.wait_for_timeout(2000); v = e.ctl('/ver')
    ok('… y sube lo pendiente una sola vez', v.count('viejo') == 1 and await g.evaluate('S.outbox.length') == 0)
    await c.close()

async def main():
    errs = []
    with Entorno() as e:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
            for f in (enlaces, cambio_de_anio, restaurar, actualizar): await f(e, b, errs)
            await b.close()
    ok('Sin errores en la app', not errs, errs[:3]); R.salir()
asyncio.run(main())
