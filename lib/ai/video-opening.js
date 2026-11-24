import {z} from 'zod';
const image=z.string().max(2000).regex(/^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\//);
const video=z.string().max(2000).regex(/^https:\/\/res\.cloudinary\.com\/[\w-]+\/video\/upload\//);
export const videoOpeningSchema=z.object({mode:z.enum(['classic','video']).default('classic'),jobId:z.string().uuid().optional(),closedUrl:image.optional(),sheetUrl:image.optional(),videoUrl:video.optional(),textColor:z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#382C22')}).strict();
export const VIDEO_OPENING_INSTRUCTIONS=' MODO APERTURA DE VIDEO: la portada con nombres y fecha se muestra fuera de tu HTML sobre una hoja generada. Conserva una sección de portada normal para compatibilidad, pero marca SOLO esa primera sección con data-video-replaced-hero="true" para ocultarla en modo video. El mensaje de bienvenida y todas las demás secciones permanecen visibles. No escribas otro video ni una apertura en HTML.';
export function videoBodyDocument(document,enabled){return enabled?document.replace('</head>','<style>[data-video-replaced-hero="true"]{display:none!important}</style></head>'):document}
export function openingReady(opening){return Boolean(opening?.closedUrl&&opening?.sheetUrl&&opening?.videoUrl)}
