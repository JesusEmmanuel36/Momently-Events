# Conexión de video del sobre

Conexión con fal.ai y apertura opcional de video del creador V2. Las invitaciones conservan la apertura clásica de forma predeterminada.

1. Crear una cuenta en https://fal.ai y abrir https://fal.ai/dashboard/keys.
2. Crear una clave con permisos API. Copiarla completa; no compartirla en chats ni prompts.
3. Guardar `FAL_KEY` en Vercel, proyecto **Momently Events**, entorno Production y Preview solo si se usará allí. Es una clave de servidor, nunca `NEXT_PUBLIC_`. No se necesita en Platillo para esta fase.
4. Para desarrollo local, añadirla a `.env.local` y reiniciar Next. No subir ese archivo a Git.
5. Desplegar los cambios y variables. Abrir `/admin/crear-con-ia-v2` → «Video del sobre · Configurar fal.ai» → «Probar conexión sin generar video».
6. La prueba solo consulta precios con autenticación. No comprueba saldo ni genera archivos. Revisar saldo prepago en el dashboard de fal antes de futuras generaciones.

Modelo: `fal-ai/kling-video/v2.5-turbo/pro/image-to-video`, clip de 5 segundos. Se generan dos imágenes verticales opacas a 1080×1920 (sobre cerrado y hoja final), luego un clip de cinco segundos con inicio y fin de referencia. Los nombres, fecha y tipo de evento se dibujan con código sobre la hoja, sin incluirlos en el video.

Endpoints privados: GET `/api/admin/ai/video-connection` informa presencia de configuración; POST prueba autenticación mediante GET a `https://api.fal.ai/v1/models/pricing`. Requieren administrador y el POST verifica mismo origen. No se devuelven credenciales, respuestas internas del proveedor ni datos de la cuenta. No hay reintentos automáticos ni solicitudes de inferencia.

Documentación: https://fal.ai/docs/documentation/setting-up/authentication y https://fal.ai/docs/documentation/model-apis/pricing


## Uso del V2

1. Introducir datos y colores normalmente. Activar «Apertura de video a pantalla completa» antes de Crear invitación completa.
2. El flujo interpreta el encargo y usa `artworkPrompt` para generar los fotogramas. En modo video omite la generación de portada/sobres clásicos; conserva la galería y las demás secciones.
3. El trabajo se guarda antes de generar, y se recupera con el mismo UUID. Las llamadas de POST ejecutan una etapa cada vez. No se vuelve a enviar un trabajo de fal ya confirmado.
4. Alternativamente, usar «Generar apertura de video» después de preparar el diseño. Puede describirse un estilo específico y cambiar el color de los textos de la hoja. Guardar borrador o cambios publicados al terminar.
5. Vista previa y página publicada muestran el sobre cerrado, reproducen el video silenciado al tocar, y mantienen la hoja como imagen fija con textos. La música existente comienza por interacción. Al acabar se habilitan el resto de la invitación y las funciones nativas.
6. Hay botón para saltar, respaldo con hoja ante error de reproducción y respeto de movimiento reducido. El modo clásico y sus imágenes quedan disponibles; desactivar el toggle no borra recursos. Para cambiar visualmente una portada existente al modo video, Modificar invitación con IA marca su sección de portada para reemplazarla por la hoja sin duplicarla.

## API y recuperación

- POST `/api/admin/ai/video-opening`: crear/reutilizar un trabajo `{id:UUID, style}`. Consulta precio autenticado antes de crear. No genera todavía.
- GET `/api/admin/ai/video-opening/{id}`: estado y recursos de un trabajo de la misma cuenta de administrador.
- POST en la misma ruta: ejecutar closed → sheet → submit → poll → store, con lease transaccional. Pasos de generación inciertos NO se repiten; se marcan `uncertain`. Consultar fal/OpenAI antes de empezar otra apertura. Fallos de consulta o almacenamiento permiten continuar sin regenerar.
- No hay cron para esta función: cerrar el editor pausa la orquestación entre etapas; un video ya enviado sigue en fal. Al volver, continuar con el mismo trabajo; también puede recuperarse por UUID en el panel. No borrar el ID mientras el proveedor procesa.
- Colección privada `aiVideoOpeningJobs`, bloqueada por las reglas fallback de Firestore. Credenciales solo servidor. Únicamente Cloudinary URLs entran al documento publicado; no enlaces temporales de fal. El resultado se copia sin audio como MP4/H.264 a Cloudinary.
- Envío ambiguo: no reenvío automático ni botón de reintento ciego. Empezar otra apertura requiere acción explícita y aviso de costos. No hay garantías de calidad o reproducción en todos los dispositivos sin prueba real.
- Costo: dos imágenes según modelo OpenAI + video según la tarifa consultada de fal + almacenamiento y ancho de banda de Cloudinary. El contador de sesión muestra generaciones de apertura completadas; revisar proveedores para consumos fallidos/inciertos. Cambiar textos o apagar el toggle no genera otro video.

Documentación del modelo: https://fal.ai/models/fal-ai/kling-video/v2.5-turbo/pro/image-to-video/llms.txt

## Apertura clásica: encabezado y hoja por prompt

V1, V2 y vista previa del trabajador conservan «Una invitación para ti», el tipo de celebración y la hoja originales por defecto. Solo un pedido explícito sobre esos elementos permite cambiarlos. Se guardan en `cover.envelopeIntro` y `cover.envelopeLetter.content`; no hay toggles ni HTML arbitrario.

Ejemplos: «Arriba del sobre cambia Una invitación para ti por Te esperamos con cariño, en Allura y más pequeño». «En la hoja del sobre reemplaza el contenido por iniciales grandes, nombres y fecha; quita el tipo de evento y el pie». «Restaura el contenido original de la hoja del sobre».

El contenido custom sustituye todas las líneas originales. Los placeholders INITIALS/NAMES/DATE/OCCASION se resuelven con los datos actuales para no copiar los nombres de la referencia. Las letras se renderizan como texto escapado con colores, tipografías y escalas limitadas. No modifica posiciones del sobre ni animación. La hoja de la apertura en video conserva su propio componente; estos campos corresponden a la apertura clásica mostrada en la referencia.
