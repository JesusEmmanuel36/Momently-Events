# Conexión de video del sobre

Esta fase prepara fal.ai, sin generar videos ni cambiar invitaciones.

1. Crear una cuenta en https://fal.ai y abrir https://fal.ai/dashboard/keys.
2. Crear una clave con permisos API. Copiarla completa; no compartirla en chats ni prompts.
3. Guardar `FAL_KEY` en Vercel, proyecto **Momently Events**, entorno Production y Preview solo si se usará allí. Es una clave de servidor, nunca `NEXT_PUBLIC_`. No se necesita en Platillo para esta fase.
4. Para desarrollo local, añadirla a `.env.local` y reiniciar Next. No subir ese archivo a Git.
5. Desplegar los cambios y variables. Abrir `/admin/crear-con-ia-v2` → «Video del sobre · Configurar fal.ai» → «Probar conexión sin generar video».
6. La prueba solo consulta precios con autenticación. No comprueba saldo ni genera archivos. Revisar saldo prepago en el dashboard de fal antes de futuras generaciones.

Modelo previsto: `fal-ai/kling-video/v2.5-turbo/pro/image-to-video`, clip de 5 segundos. La generación, cola persistente, almacenamiento en Cloudinary y reproductor cerrado → video → abierto son la siguiente fase, todavía no se implementan aquí.

Endpoints privados: GET `/api/admin/ai/video-connection` informa presencia de configuración; POST prueba autenticación mediante GET a `https://api.fal.ai/v1/models/pricing`. Requieren administrador y el POST verifica mismo origen. No se devuelven credenciales, respuestas internas del proveedor ni datos de la cuenta. No hay reintentos automáticos ni solicitudes de inferencia.

Documentación: https://fal.ai/docs/documentation/setting-up/authentication y https://fal.ai/docs/documentation/model-apis/pricing
