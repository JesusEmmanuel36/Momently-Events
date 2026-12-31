import {requireAdmin} from '@/lib/auth/session';
import {assertSameOrigin} from '@/lib/security/same-origin';
import {completeR2Conversion} from '@/lib/media/convert-upload';
import {apiError,ValidationError} from '@/lib/errors';
export const runtime='nodejs';export const maxDuration=300;
export async function POST(request){try{assertSameOrigin(request);const actor=await requireAdmin();const text=await request.text();if(text.length>4000)throw new ValidationError();const body=JSON.parse(text);if(typeof body?.ticket!=='string'||Object.keys(body).some(k=>k!=='ticket'))throw new ValidationError();return Response.json(await completeR2Conversion(body.ticket,actor.uid),{headers:{'Cache-Control':'no-store'}});}catch(error){return apiError(error);}}
