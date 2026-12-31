# Migración gradual a Cloudflare R2

Estado: inventario preparado y conexión R2 verificada; entrega y subidas siguen usando Cloudinary. Ningún enlace se cambia al ejecutar el inventario.

## 1. Configurar Cloudflare

Activar R2 y crear `momently-media`, almacenamiento Standard. Crear una clave S3 de R2 con permisos Object Read & Write limitada a ese bucket. Guardar en `.env.local` (no pegar claves en chats):

```
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=momently-media
R2_PUBLIC_BASE_URL=
```

La URL S3 termina en `.r2.cloudflarestorage.com`: es para operaciones autenticadas, no para publicar archivos. Para producción configurar un dominio propio de medios; `r2.dev` es solo para pruebas. No comprar un dominio antes de comprobar si hay uno disponible en la cuenta. Las fotos sujetas a control de acceso deben conservar ese control y no publicarse indiscriminadamente en un bucket abierto.

## 2. Inventario de solo lectura

Desde el proyecto:

```
node scripts/media/inventory.mjs --firebase --cloudinary --out /private/tmp/momently-media-inventory
```

No descarga archivos multimedia ni escribe en servicios externos. Consulta eventos paginados, enlaces literales del proyecto y recursos image/video/raw upload de Cloudinary, incluidas fotos QR. Omite listas de invitados y confirmaciones. Los reportes locales tienen permisos restringidos y no deben publicarse en Git.

`references.json` conserva URLs exactas y dónde se usan; `cloudinary-originals.json` contiene originales y tamaños; `local-files.json` lista candidatos de public; `events.json` identifica eventos sin guardar textos privados; `summary.json` resume cantidades. Los enlaces transformados/firmados necesitan revisión. Listar originales no basta para reproducir derivados.

## 3. Próxima fase: copia y verificación

Implementar copia reanudable a R2 con mapa de URL original → objeto destino y verificación de tamaño/hash. Validar transparencia, formatos, audio/video y Range requests. Preparar variantes de tamaño para evitar servir imágenes enormes. No depender de copias en formato negociado f_auto sin registrar su formato real.

Primero copiar una muestra, después lotes. La copia de Cloudinary consume transferencia de origen. Conservar originales en Cloudinary. Migrar nuevas subidas y QR, validaciones de URL, CSP y optimización compartida antes de activar entrega. Mantener un interruptor de reversión. Revisar invitaciones con recursos locales separadamente: esos archivos consumen Vercel, no Cloudinary.

Documentación: https://developers.cloudflare.com/r2/get-started/ · https://developers.cloudflare.com/r2/api/tokens/ · https://developers.cloudflare.com/r2/buckets/public-buckets/

## Pruebas de conexión y copia piloto

```
node scripts/media/r2-check.mjs
node scripts/media/r2-check.mjs --write-check
node scripts/media/r2-sample-copy.mjs
node scripts/media/r2-sample-copy.mjs --apply
```

La comprobación de escritura crea `migration-checks/connectivity.json`. La copia piloto limita la muestra a un WebP, un PNG y un MP3 referenciados por eventos; cada archivo debe ser menor de 6 MB. Verifica SHA-256 leyendo desde R2 y guarda `/private/tmp/momently-media-inventory/r2-sample-manifest.json` para no duplicar copias. Una segunda ejecución reutiliza los destinos comprobados. No cambia permisos públicos, Firebase ni Cloudinary. Antes de servir en producción hay que configurar el dominio de medios y la entrega optimizada, además de revisar las reglas de acceso de fotos QR.

## Copia reanudable de imágenes utilizadas por eventos

```
node scripts/media/r2-copy-images.mjs --limit 25
node scripts/media/r2-copy-images.mjs --apply --limit 25
```

El primer comando solo calcula el lote. El segundo copia hasta 25 imágenes pendientes y verifica SHA-256 por S3 y tamaño/tipo MIME desde el dominio público. Repetirlo continúa desde el checkpoint. El inventario se conserva en `.media-migration/inventory` y el checkpoint en `.media-migration/images-manifest.json`; ambos quedan excluidos de Git. Respaldar esa carpeta antes de mover el proceso a otra máquina. El candado `images.lock` impide dos copias simultáneas; si el proceso se termina bruscamente, confirmar que no siga ejecutándose antes de quitarlo.

Solo incluye originales públicos JPEG/PNG/WebP/AVIF referenciados por eventos, de hasta 25 MB. Excluye fotos QR, archivos privados, imágenes animadas y enlaces especiales. No publica los inventarios ni modifica documentos de Firebase. Mantiene originales idénticos y crea WebP calidad 85, alfa 100, con anchos 480/800/1200/1600, sin ampliar imágenes pequeñas. Las variantes tienen versión en el nombre para conservar caché inmutable. La futura entrega debe elegir solo copias verificadas y conservar fallback al original de Cloudinary. Las estadísticas de compresión de un lote no equivalen al ahorro de toda la cuenta.

Las variables en Vercel permiten que el servidor acceda a R2, pero por sí solas no cambian la entrega ni las subidas. Todavía falta integrar el mapa de entrega, validaciones/CSP y nuevas subidas antes de activar R2 en producción.

## Copia completa de la biblioteca pública

```
node scripts/media/r2-copy-library.mjs
node scripts/media/r2-copy-library.mjs --apply --concurrency 4
node scripts/media/r2-copy-status.mjs
```

El primer comando solo calcula el alcance. El segundo copia todos los originales públicos `upload` de la biblioteca conectada, incluidas imágenes, audio, video y fotos QR ya públicas en Cloudinary. No incluye material privado/firmado ni modifica el control por fecha o los datos del panel. No consulta modelos de IA. Los originales conservan sus bytes y formato. Aún no activa la entrega desde R2 ni configura nuevas subidas.

El proceso hace hasta cuatro transferencias en paralelo y tres intentos por archivo. Guarda un recibo privado por URL en `.media-migration/library/receipts`, con destino, tamaño y hash SHA-256. Comprueba cada copia leyendo R2, y comprueba tamaño/tipo desde el dominio público; para audio/video también exige Range/206. No sobrescribe destinos existentes si sus metadatos no coinciden. Los errores quedan en `library/errors`. Ante fallos de autenticación o varios fallos de conexión se detiene para evitar reintentos interminables. La caché local solo conserva archivos pendientes: se elimina cada temporal después de guardar el recibo verificado, sin tocar archivos del proyecto ni de Cloudinary. Reejecutar el mismo comando continúa omitiendo los recibos completos. Para pausar, enviar SIGTERM al PID de `progress.json`; deja finalizar las transferencias en curso y guarda el avance.

La copia puede ejecutarse con `caffeinate -i` en macOS para evitar reposo por inactividad mientras trabaja. Cerrar la tapa, apagar el equipo o perder internet puede interrumpirla. El log de la ejecución en segundo plano es `.media-migration/library/background.log`. No subir recibos, inventarios, errores ni caché a Git ni al bucket público.

## Entrega y cargas integradas

El mapa versionado `lib/media/generated/r2-map.json` contiene el índice cifrado de los archivos ya verificados. Se cifra con AES-256-GCM y una clave derivada mediante HKDF de R2_SECRET_ACCESS_KEY: el repositorio público no expone el índice completo de fotos. La clave secreta no se incluye en el archivo. El servidor lo descifra con la variable ya configurada; al rotar esa clave hay que reexportar el mapa y desplegarlo. Si no se puede leer, se conserva la entrega antigua de Cloudinary. Se genera con `node scripts/media/r2-export-map.mjs`. Se importa solo en módulos de servidor: el navegador no descarga los 6,812 registros. El inventario y los recibos privados siguen excluidos de Git.

`/api/media/delivery` consulta el mapa y redirige a R2. Las URLs de Firebase permanecen intactas. Para imágenes rasterizadas prepara como máximo cuatro variantes WebP (480/800/1200/1600) bajo demanda y las guarda en R2; conserva orientación y alfa, no amplía ni recorta y usa el original cuando el resultado no es menor. SVG, GIF animado, audio y video conservan sus originales. El navegador/CDN almacenan las redirecciones en caché. Los archivos desconocidos de Cloudinary conservan su entrega original; se aceptan solo orígenes permitidos, nunca URLs arbitrarias. La ruta de descarga permite únicamente imágenes y establece Content-Disposition sin fl_attachment de Cloudinary.

Con las cinco variables R2 configuradas, Next habilita la entrega al compilar. Las nuevas cargas compatibles del creador usan PUT firmado directo a R2 (10 minutos, tipo y tamaño firmados, sin exponer la clave secreta). Recursos generados, videos de apertura y fotos QR se guardan en R2. Las galerías QR combinan las fotos migradas del mapa con el prefijo de nuevas fotos de cada evento; mantienen fechas, permisos del panel y paginación. Los modelos reciben referencias desde R2 para los recursos migrados. CSP, capturas de pantalla y validaciones permiten únicamente el dominio propio de R2 y las rutas antiguas de Cloudinary.

Compatibilidad residual: archivos MPEG que necesitan conversión continúan por la ruta Cloudinary existente para no romper su reproducción. Clientes externos antiguos del endpoint de uploads que envían solo `kind` conservan el protocolo anterior; el cliente de trabajador incluido ahora envía nombre y tamaño para usar R2. Para evitar esa excepción, actualizar esos consumidores a la nueva versión del cliente o enviar `kind`, `fileName`, `size` y, opcionalmente, `contentType`, y respetar `provider: r2`, `method: PUT`, `headers` y `url`. No se puede afirmar consumo cero en Cloudinary hasta comprobar los consumidores externos y los fallbacks en producción.

CORS se configuró en el bucket desde el panel de Cloudflare porque la clave S3 de objetos no permite cambiar esa política: GET/HEAD públicos y PUT desde Momently y localhost:3000. Para otros dominios de preview o puertos locales agregar explícitamente su origen a las reglas PUT del bucket. No ampliar las claves de objetos a permisos de administración solo para cambiar CORS.

Reversión: configurar `NEXT_PUBLIC_R2_DELIVERY=off` y volver a desplegar para que las URLs antiguas vuelvan al optimizador Cloudinary. `R2_DELIVERY=off` deshabilita la resolución de URLs antiguas en el servidor; las redirecciones ya cacheadas pueden persistir hasta vencer. `R2_STORAGE=off` restaura las nuevas cargas al proveedor anterior. Los archivos nuevos que solo existen en R2 siguen necesitando R2. No eliminar fuentes mientras se valida la migración.

Validación local inicial: 4,127 referencias únicas de eventos cubiertas por el mapa (100%, incluidas cuatro rutas f_mp3 redundantes de originales MP3). Una invitación IA móvil completa abrió el sobre, portada, galería y audio con cero solicitudes a Cloudinary. Se verificó una galería de 117 fotos sin duplicados; una nueva foto de prueba se pudo guardar, listar y descargar como attachment. También se probó una carga firmada desde Chromium con CORS, sin realizar llamadas de generación pagadas.

Para repetir la auditoría de cobertura del último inventario: `node scripts/media/r2-delivery-audit.mjs`. El reporte privado se guarda en `.media-migration/delivery-audit.json`. No equivale a una auditoría de tráfico de producción: debe comprobarse después de desplegar el código. En una prueba HTTP una foto de 1,612,318 bytes se entregó en WebP a 800 px con 331,382 bytes (79% menos); esa muestra no es una estimación de ahorro global. Audio MP3 y video MP4 devolvieron Range/206 desde R2.
