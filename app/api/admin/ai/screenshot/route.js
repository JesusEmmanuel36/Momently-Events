import {requireAdmin} from '@/lib/auth/session';
import {assertSameOrigin} from '@/lib/security/same-origin';
import {apiError,ValidationError} from '@/lib/errors';
import {captureInvitation} from '@/lib/ai/invitation-screenshot';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=120;
export async function POST(request){try{
 assertSameOrigin(request);await requireAdmin();
 const raw=await request.text();if(Buffer.byteLength(raw)>650000)throw new ValidationError('El diseño es demasiado grande para capturarlo.');
 let input;try{input=JSON.parse(raw)}catch{throw new ValidationError('Solicitud de captura inválida.')}
 const result=await captureInvitation(input);
 return new Response(new Uint8Array(result.buffer),{headers:{'Content-Type':result.type,'Content-Disposition':`attachment; filename="invitacion-completa-movil.${result.extension}"`,'Cache-Control':'private, no-store','X-Capture-Width':String(result.width),'X-Capture-Height':String(result.height),'X-Capture-Missing-Images':String(result.missingImages)}});
}catch(error){return apiError(error)}}
