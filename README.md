# Cuadre
App de finanzas familiares. Funciona sin internet y se sincroniza con un Excel en Google Drive.

- `index.html`, `sw.js`: la app (`sw.js` es lo que permite abrirla sin internet).
- `puente/Codigo.gs`: el código de Apps Script, sin claves ni códigos de archivos privados.
- `pruebas/`: pruebas con datos inventados.

**Antes de publicar cualquier cambio:** subir la versión en `index.html` y `sw.js`, y correr `bash pruebas/revisar.sh`. Si algo falla, no se publica. La revisión también se detiene si encuentra claves, enlaces privados o datos personales. GitHub la repite en cada propuesta de cambios y en `main`.
