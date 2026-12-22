"""Piezas compartidas por test_casos.py y test_pantallas.py: levanta la app y puentes simulados con datos inventados.
Cada archivo usa sus propios puertos, así pueden correr al mismo tiempo."""
import json, os, socket, subprocess, sys, time, urllib.request
from pathlib import Path
RAIZ = Path(__file__).resolve().parent.parent
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
PRUEBA = 'https://script.google.com/macros/s/PRUEBA/exec'
OTRO = 'https://script.google.com/macros/s/OTRO/exec'

def puerto_libre():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0)); return s.getsockname()[1]

class Entorno:
    """Uso: with Entorno() as e:  e.app es la dirección de la app; e.ctl(ruta) maneja la base simulada."""
    def __enter__(self):
        self.puertos = {'PRUEBA': puerto_libre(), 'OTRO': puerto_libre()}
        web = puerto_libre(); self.app = f'http://localhost:{web}/index.html'
        nada = {'stdout': subprocess.DEVNULL, 'stderr': subprocess.DEVNULL}
        self.procesos = [subprocess.Popen(['node', 'pruebas/servidor.js'], cwd=RAIZ, env={**os.environ, 'PUERTO': str(p)}, **nada) for p in self.puertos.values()]
        self.procesos.append(subprocess.Popen([sys.executable, '-m', 'http.server', str(web)], cwd=RAIZ, **nada))
        for p in [*self.puertos.values(), web]:
            for _ in range(100):
                try: socket.create_connection(('localhost', p), 1).close(); break
                except OSError: time.sleep(.1)
            else: self.__exit__(); raise RuntimeError(f'No arrancó el servidor de pruebas {p}')
        return self
    def __exit__(self, *_):
        for p in self.procesos: p.terminate()
    def ctl(self, ruta, base='PRUEBA'):
        q = urllib.request.Request(f'http://localhost:{self.puertos[base]}{ruta}', data=b'{}', method='POST')
        return json.loads(urllib.request.urlopen(q).read())['vivas']
    def reset(self):
        for b in self.puertos: self.ctl('/reset', b)
    async def contexto(self, navegador, ancho=390, alto=844, **k):
        c = await navegador.new_context(locale='es-CO', timezone_id='America/Bogota', viewport={'width': ancho, 'height': alto}, **k)
        async def puente(route):
            base = 'OTRO' if '/OTRO/' in route.request.url else 'PRUEBA'
            try:
                r = await route.fetch(url=f'http://localhost:{self.puertos[base]}/exec', method='POST', post_data=route.request.post_data)
                await route.fulfill(response=r, headers={'content-type': 'application/json', 'access-control-allow-origin': '*'})
            except Exception:
                try: await route.abort()
                except Exception: pass
        await c.route('https://script.google.com/**', puente)
        await c.route('https://fonts.g*/**', lambda r: r.abort())
        return c
    async def pagina(self, c, errores, hash=''):
        g = await c.new_page(); g.on('pageerror', lambda e: errores.append(str(e)))
        await g.goto(self.app + hash); await g.wait_for_timeout(500); return g
    async def conectar(self, g, quien='Ana'):
        await g.evaluate(f"conectar('{PRUEBA}','prueba123')")
        await g.wait_for_function('S.data && S.cfg.url')
        await g.evaluate(f"S.cfg.user='{quien}';guardar()"); await g.wait_for_timeout(500)
        await g.evaluate('cerrarSheet()'); await g.wait_for_timeout(350)

class Resultado:
    def __init__(self): self.malas = []; self.n = 0
    def ok(self, nombre, cumple, detalle=''):
        self.n += 1; print(('✅ ' if cumple else '❌ ') + nombre + (f' ({detalle})' if detalle != '' and not cumple else ''), flush=True)
        if not cumple: self.malas.append(nombre)
    def salir(self):
        print(f'\n{self.n} pruebas, ' + (f'{len(self.malas)} FALLAS' if self.malas else 'todo bien')); sys.exit(1 if self.malas else 0)
