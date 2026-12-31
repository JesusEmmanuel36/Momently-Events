import {apiError} from '@/lib/errors';
import {resolveR2Delivery,migratedSource} from '@/lib/media/r2-delivery';
import {isR2Source,isMediaSource} from '@/lib/media/source';
export const runtime='nodejs';
export const maxDuration=60;
export async function GET(request){try{
 const query=new URL(request.url).searchParams,src=query.get('src')||'',width=query.get('w');
 if((!migratedSource(src)&&!isR2Source(src)&&!isMediaSource(src,'any'))||src.length>2000||(width&&!/^(480|800|1200|1600)$/.test(width)))return new Response('Recurso no disponible',{status:404});
 const url=await resolveR2Delivery(src,width);
 if(query.get('download')==='1'){
  if(!isMediaSource(src,'image'))return new Response('Recurso no disponible',{status:404});
  // Files are public; stream to set attachment without Cloudinary fl_attachment.
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000)});
  if(!response.ok)return new Response('No se pudo descargar',{status:502});
  const extension=new URL(url).pathname.split('.').at(-1).replace(/[^a-z0-9]/gi,'');
  return new Response(response.body,{headers:{'Content-Type':response.headers.get('content-type')||'application/octet-stream','Content-Disposition':`attachment; filename="foto.${extension}"`,'Cache-Control':'private,no-store','X-Content-Type-Options':'nosniff'}});
 }
 return new Response(null,{status:307,headers:{Location:url,'Cache-Control':'public,max-age=3600,s-maxage=86400','X-Content-Type-Options':'nosniff'}});
}catch(error){return apiError(error);}}
