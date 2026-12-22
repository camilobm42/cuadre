#!/bin/bash
# Revisión obligatoria antes de publicar. Si algo falla, termina con error y NO se publica.
cd "$(dirname "$0")/.." || exit 1
for f in index.html sw.js manifest.webmanifest icon-192.png icon-512.png apple-touch-icon.png logo-piezas.svg favicon.svg favicon.ico icon-maskable-512.png puente/Codigo.gs; do
  [ -s "$f" ] || { echo "❌ $f no existe o está VACÍO"; exit 1; }
done
A=$(grep -o "APP_VERSION = '[0-9.]*'" index.html | grep -o "[0-9.]*[0-9]"); W=$(grep -o "cuadre-v[0-9.]*" sw.js | head -1 | sed 's/cuadre-v//')
[ "$A" = "$W" ] || { echo "❌ Versiones distintas: app $A, sw.js $W"; exit 1; }
node --check sw.js || exit 1
echo "✅ Archivos completos, versión $A"
node pruebas/test_puente.js || exit 1
node pruebas/servidor.js & S1=$!; python3 -m http.server 8765 >/dev/null 2>&1 & S2=$!; sleep 1.5
python3 pruebas/test_app.py "$@"; R=$?; kill $S1 $S2 2>/dev/null; exit $R
