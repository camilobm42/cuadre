#!/bin/bash
# Revisión obligatoria antes de publicar. Si algo falla, termina con error y NO se publica.
# Uso: bash pruebas/revisar.sh [carpeta para capturas]
cd "$(dirname "$0")/.." || exit 1
for f in index.html sw.js manifest.webmanifest icon-192.png icon-512.png apple-touch-icon.png logo-piezas.svg favicon.svg favicon.ico icon-maskable-512.png puente/Codigo.gs; do
  [ -s "$f" ] || { echo "❌ $f no existe o está VACÍO"; exit 1; }
done
A=$(grep -o "APP_VERSION = '[0-9.]*'" index.html | grep -o "[0-9.]*[0-9]"); W=$(grep -o "cuadre-v[0-9.]*" sw.js | head -1 | sed 's/cuadre-v//')
[ "$A" = "$W" ] || { echo "❌ Versiones distintas: app $A, sw.js $W"; exit 1; }
node --check sw.js || exit 1
echo "✅ Archivos completos, versión $A"
node pruebas/test_privados.js || exit 1
node pruebas/privados.js || exit 1
node pruebas/test_puente.js || exit 1

# Las pruebas en navegador corren al mismo tiempo; se muestran en orden al terminar
T=$(mktemp -d); node pruebas/servidor.js & S1=$!; python3 -m http.server 8765 >/dev/null 2>&1 & S2=$!
trap 'kill $S1 $S2 2>/dev/null; rm -rf "$T"' EXIT
sleep 1.5
python3 pruebas/test_app.py "$@" >"$T/app" 2>&1 & P1=$!
python3 pruebas/test_casos.py >"$T/casos" 2>&1 & P2=$!
python3 pruebas/test_pantallas.py "$@" >"$T/pantallas" 2>&1 & P3=$!
python3 pruebas/test_presupuesto.py >"$T/presupuesto" 2>&1 & P4=$!
R=0
wait $P1 || R=1; echo; echo "— La app"; cat "$T/app"
wait $P2 || R=1; echo; echo "— Enlaces, cambio de año, copias y actualización"; cat "$T/casos"
wait $P3 || R=1; echo; echo "— Pantallas de 320 a 1440 px"; cat "$T/pantallas"
wait $P4 || R=1; echo; echo "— Lo que necesito y presupuesto"; cat "$T/presupuesto"
echo; [ $R = 0 ] && echo "✅ TODO BIEN: se puede publicar" || echo "❌ Hay fallas: NO se publica"
exit $R
