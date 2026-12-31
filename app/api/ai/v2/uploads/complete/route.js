import {workerActor,workerJson,privateHeaders} from '@/lib/ai/worker/http';
import {completeR2Conversion} from '@/lib/media/convert-upload';
import {apiError,ValidationError} from '@/lib/errors';
export const runtime='nodejs';export const maxDuration=300;
export async function POST(request){try{const actor=await workerActor(request,{write:true}),body=await workerJson(request,4000);if(typeof body?.ticket!=='string'||Object.keys(body).some(k=>k!=='ticket'))throw new ValidationError();return Response.json(await completeR2Conversion(body.ticket,actor.uid),{headers:privateHeaders});}catch(error){return apiError(error);}}
