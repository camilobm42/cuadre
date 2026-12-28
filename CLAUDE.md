# Cuadre
App de finanzas familiares. Funciona sin internet y se sincroniza con un Excel en Google Drive.
Responder a Camilo en español sencillo, con la conclusión primero.

## Piezas
- `index.html`: toda la app, sin dependencias ni compilación.
- `sw.js`: permite abrirla sin internet.
- `puente/Codigo.gs`: Apps Script que lee y escribe el Excel.
- `pruebas/`: puente simulado y pruebas con datos inventados.

## Nunca
- Subir claves, enlaces /exec reales, códigos de Excel o carpeta, ni datos reales. El repositorio es público, también sus ramas y su historial.
- Probar contra el puente o el Excel reales.
- Descartar en silencio un cambio sin subir o rechazado.
- Cambiar `finfam_v1` (los datos guardados en el celular) sin migrarlos.
- Publicar en `main` sin aprobación de Camilo: GitHub Pages lo pone en vivo de inmediato.

## Decisiones de Camilo (no cambiarlas sin preguntarle)
- La app gestiona todo; el Excel queda como base de datos y consulta.
- No pedirle ni escribir en el chat la clave familiar ni el enlace del puente.
- La pantalla del mes muestra todos los pagos, sin resumirlos. Pagos pendientes, movimientos y "¿En qué se va la plata?" se pueden colapsar.
- Primero el celular (iPhone); en PC se usan dos columnas.
- Las copias manuales van al celular o a Descargas del PC, no a iCloud.

## Reglas de datos
- Una fila por registro, con ID. Borrar es marcar `borrado`.
- `aplicarOps` en la app y `aplicar_` en el puente deben comportarse igual.
- Cambiar de conexión siempre se pregunta y conserva lo que falta por subir.
- El presupuesto de siempre está en la categoría. Los cambios por mes son filas de `gastos` con año 2000 (códigos `prs_`, `prh_`, `prc_`; ver "presupuesto del mes" en `index.html`). No borrarlas ni sumarlas como gastos.
- «Necesito» cuenta cada peso una sola vez y nunca ajusta un presupuesto solo.
- Escapar con `esc()` todo texto del usuario que vaya a la pantalla.

## Antes de entregar
1. Subir la versión en `index.html` y `sw.js`.
2. Correr `bash pruebas/revisar.sh` después del último cambio y ANTES de subir cualquier rama. GitHub la repite, pero para entonces lo subido ya es público.
   Necesita Node, Python con `playwright` y Chrome. Si Chrome está en otra ruta: `CHROME=/ruta/a/chrome`.
3. Toda falla corregida deja una prueba que fallaba antes.
4. Si cambia algo visual, correr `bash pruebas/revisar.sh /tmp/capturas` (la carpeta debe existir) y mirar las capturas.
5. Si cambia `Codigo.gs`, avisar a Camilo: debe actualizarlo a mano en Apps Script con "Nueva versión", nunca "Nueva implementación".
6. Después de publicar, comprobar que `sw.js` en vivo no quedó vacío. En el celular la versión nueva entra en la segunda apertura.
7. Decir qué se probó y qué no.
