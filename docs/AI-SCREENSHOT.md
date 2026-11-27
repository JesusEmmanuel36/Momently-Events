# Captura completa de invitaciones IA

V1 y V2 comparten el botón **Descargar captura completa**, en las acciones superiores y debajo de la vista previa. No requiere guardar ni publicar el diseño. Usa los datos actuales del editor, a 390 px de ancho móvil, aunque la vista previa esté en escritorio.

La captura corresponde a la invitación abierta: desde portada hasta la última sección, con galerías y vistas previas nativas de RSVP/pases/fotos habilitadas. Las animaciones se llevan a estado visible; el video de apertura se representa por su hoja final con nombres y fecha. No captura la interfaz del admin ni reproduce música, ni envía formularios. No incluye la pantalla transitoria del sobre cerrado.

Se descarga PNG. Si supera 4 MB, se entrega JPG a calidad 90 para respetar el límite de respuesta serverless sin recortar la página. Si excede 60 000 px de altura o el resultado sigue superando 4 MB, muestra un error explícito; no devuelve una captura incompleta. Si no cargan imágenes, se avisa al usuario después de la descarga.

POST `/api/admin/ai/screenshot` requiere sesión de administrador y mismo origen. No acepta URLs de páginas arbitrarias, solo un diseño validado. Chromium aislado no recibe cookies ni claves del administrador. El único JS externo permitido es el runtime confiable incluido en el proyecto; se sirven localmente las tres fuentes. Solo se cargan imágenes/videos desde uploads de Cloudinary con GET, sin seguir redirects. Se bloquean APIs de la app, hosts privados, scripts ajenos, WebSockets y service workers.

## Despliegue

- Requiere Node.js 22.17+ o 24 en Vercel.
- Vercel/Linux usa `@sparticuz/chromium` con `playwright-core`, paquetes externos del servidor. Next incluye el binario comprimido, las fuentes y el runtime solo en el bundle de esta ruta.
- Desarrollo macOS utiliza Google Chrome instalado en la ruta habitual, en un perfil temporal de Playwright.
- No necesita claves ni saldo de IA. Tiene costo normal de ejecución en Vercel y carga los recursos de Cloudinary necesarios para la captura.
- Una captura simultánea por instancia; el botón permanece deshabilitado durante la ejecución. Se cierra el navegador en todos los casos.

Verificación: pruebas de validación y política de red, suite del proyecto y prueba real local con Chrome y una invitación sintética de cuatro secciones, salida 390×3600.
