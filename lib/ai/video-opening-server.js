import {r2OriginalUrl} from '../media/r2-delivery.js';
import {assertCloudinaryAllowed} from '../media/provider-policy.js';
import {r2Configured,putR2Buffer} from '../media/r2.js';
import 'server-only';
import {createHash,randomUUID} from 'node:crypto';
import {Timestamp} from 'firebase-admin/firestore';
import {getAdminDb} from '../firebase/admin.js';
import {AppError,ConflictError,ForbiddenError,NotFoundError,ValidationError} from '../errors.js';
import {generateArtwork} from './artwork-provider.js';
import {FAL_ENVELOPE_MODEL,checkFalVideoConnection} from './fal-video.js';
const collection='aiVideoOpeningJobs';
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function falQueueUrl(value,id){const u=new URL(value);if(u.origin!=='https://queue.fal.run'||u.username||u.password||u.search||u.hash||!['/fal-ai/kling-video/requests/'+id,'/fal-ai/kling-video/requests/'+id+'/status'].includes(u.pathname))throw new AppError('fal.ai devolvió una dirección de seguimiento inválida.',502);return u.href}
function resourceUrl(value){const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port||!(u.hostname==='fal.media'||u.hostname.endsWith('.fal.media')||u.hostname==='storage.googleapis.com'&&u.pathname.startsWith('/falserverless/')))throw new AppError('fal.ai devolvió un archivo inesperado.',502);return u.href}
export function videoJobResult(job){return {id:job.id,status:job.status,step:job.step,closedUrl:job.closedUrl||null,sheetUrl:job.sheetUrl||null,videoUrl:job.videoUrl||null,error:job.error||null,consumption:job.consumption||[],quote:job.quote||null}}
export async function getVideoJob(id,uid,{db=getAdminDb()}={}){if(!idPattern.test(id||''))throw new ValidationError('Trabajo de video inválido.');const ref=db.collection(collection).doc(id),snap=await ref.get();if(!snap.exists)throw new NotFoundError();const job={id,...snap.data()};if(job.uid!==uid)throw new ForbiddenError();return {ref,job}}
export async function createVideoJob({id,style},uid,{db=getAdminDb(),check=checkFalVideoConnection}={}){
 if(!idPattern.test(id||'')||typeof style!=='string'||style.trim().length<5||style.length>8000)throw new ValidationError('Describe el estilo y colores de la apertura.');
 const ref=db.collection(collection).doc(id),existing=await ref.get();
 if(existing.exists){if(existing.data().uid!==uid)throw new ForbiddenError();if(existing.data().style!==style.trim())throw new ConflictError('El trabajo pertenece a otro estilo. Inicia una apertura nueva.');return videoJobResult({id,...existing.data()})}
 const quote=await check();
 return db.runTransaction(async tx=>{const snap=await tx.get(ref);if(snap.exists){if(snap.data().uid!==uid||snap.data().style!==style.trim())throw new ConflictError('Trabajo existente con otro encargo.');return videoJobResult({id,...snap.data()})}
 const job={uid,style:style.trim(),status:'queued',step:'closed',consumption:[],quote:quote.price,createdAt:Timestamp.now(),updatedAt:Timestamp.now()};tx.create(ref,job);return videoJobResult({id,...job})});
}
export async function advanceVideoJob(id,uid,{db=getAdminDb(),artwork=generateArtwork,fetcher=fetch,env=process.env,clock=Date.now,upload=uploadOpeningVideo}={}){
 const {ref}=await getVideoJob(id,uid,{db}),lease=randomUUID();
 const job=await db.runTransaction(async tx=>{const snap=await tx.get(ref),j=snap.data();if(['completed','failed','uncertain'].includes(j.status))return null;
 if(j.status==='running'){if(j.leaseUntil?.toMillis()>clock())return null;tx.update(ref,{status:'uncertain',error:'La operación anterior terminó sin confirmar. Revisa el consumo antes de crear otro trabajo.',updatedAt:Timestamp.now()});return null}
 tx.update(ref,{status:'running',lease,leaseUntil:Timestamp.fromMillis(clock()+360000),updatedAt:Timestamp.now()});return {id,...j}});
 if(!job)return videoJobResult((await getVideoJob(id,uid,{db})).job);
 let patch;let paidOperation=false;
 try{
 if(job.step==='closed'||job.step==='sheet'){
  paidOperation=true;const result=await artwork({kind:job.step==='closed'?'video-closed':'video-sheet',prompt:job.style,referenceUrl:job.closedUrl||''},uid);
  patch={...(job.step==='closed'?{closedUrl:result.url,step:'sheet'}:{sheetUrl:result.url,step:'submit'}),consumption:[...job.consumption,{kind:job.step,model:result.model||'',cost:result.cost||null}]};
 }else if(job.step==='submit'){
  if(!env.FAL_KEY?.trim())throw new AppError('Falta FAL_KEY en el servidor.',503);
  // Resolve storage before marking a potentially billable request as started.
  const closedSource=r2OriginalUrl(job.closedUrl),sheetSource=r2OriginalUrl(job.sheetUrl);
  // Fixed model, no dynamic URLs or names/guest data. No automatic retry of billable submit.
  paidOperation=true;
  const response=await fetcher('https://queue.fal.run/'+FAL_ENVELOPE_MODEL,{method:'POST',headers:{Authorization:'Key '+env.FAL_KEY,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(30000),body:JSON.stringify({image_url:closedSource,tail_image_url:sheetSource,duration:'5',enable_safety_checker:true,cfg_scale:.5,negative_prompt:'cartoon, illustration, anime, watercolor, plastic CGI, blurry paper, text, letters, morphing, melting, distorted envelope, extra envelopes, flicker, jump cuts, camera shake',prompt:'ULTRA-PHOTOREALISTIC live-action luxury stationery product shot, elegant, beautiful and tactile, not an animation or CGI aesthetic. Maintain real paper fibers, folds, thickness, subtle foil or wax details and physically consistent studio lighting and soft shadows throughout. One continuous elegant invitation opening, locked frontal camera. Begin EXACTLY at the supplied closed-envelope image. Gently open the flap, lift a blank invitation sheet and bring it forward to fill the screen, ending EXACTLY at the supplied final sheet. Preserve colors, decorations and geometry. Smooth restrained motion, no text, no writing, no people, no extra envelopes, no cuts or camera rotations. Finish motionless on the blank sheet. Do not morph, melt or redesign the paper; the flap unfolds along its crease and the sheet slides as a rigid physical sheet. No flicker or changes of exposure. Apply the following art direction only to materials, palette and ornaments while preserving these two frames and the opening sequence: '+job.style})});
  if(!response.ok){paidOperation=false;throw new AppError(response.status===403?'fal.ai no autorizó la generación. Revisa el saldo, permisos y estado de tu cuenta.':response.status===429?'fal.ai está ocupado. Conserva este trabajo; no se reenviará automáticamente.':'fal.ai rechazó la generación del video.',502)}
  const result=await response.json();if(!idPattern.test(result.request_id||''))throw new AppError('No se pudo confirmar el identificador del video.',502);
  patch={requestId:result.request_id,statusUrl:falQueueUrl(result.status_url,result.request_id),resultUrl:falQueueUrl(result.response_url,result.request_id),step:'poll'};
 }else if(job.step==='poll'){
  const options={headers:{Authorization:'Key '+env.FAL_KEY},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)};
  const response=await fetcher(falQueueUrl(job.statusUrl,job.requestId),options);if(!response.ok)throw new AppError('No se pudo consultar el video. Puedes continuar este mismo trabajo sin generar otro.',502);
  const status=await response.json();
  if(['IN_QUEUE','IN_PROGRESS'].includes(status.status))patch={step:'poll'};
  else if(status.status==='COMPLETED'){
   const result=await fetcher(falQueueUrl(job.resultUrl,job.requestId),options);if(!result.ok)throw new AppError('No se pudo recuperar el resultado del video.',502);
   const output=await result.json();patch={step:'store',sourceVideoUrl:resourceUrl(output.video?.url),consumption:[...job.consumption,{kind:'video',model:FAL_ENVELOPE_MODEL,cost:{usd:job.quote?.unit==='seconds'||job.quote?.unit==='second'?job.quote.unitPrice*5:null},seconds:5}]};
  }else throw new AppError('fal.ai no completó el video. Revisa el trabajo en su panel.',502);
 }else if(job.step==='store'){patch={videoUrl:await upload(job.sourceVideoUrl,id,{env,fetcher}),step:'done',status:'completed'}}
 else throw new ValidationError('Etapa de video inválida.');
 await db.runTransaction(async tx=>{const snap=await tx.get(ref);if(snap.data()?.lease===lease)tx.update(ref,{...patch,status:patch.status||'queued',error:null,leaseUntil:Timestamp.fromMillis(0),updatedAt:Timestamp.now()})});
 }catch(error){
 const retryableRead=['poll','store'].includes(job.step);
 await db.runTransaction(async tx=>{const snap=await tx.get(ref);if(snap.data()?.lease===lease)tx.update(ref,{status:retryableRead?'queued':paidOperation?'uncertain':'failed',error:error instanceof AppError?error.message:'No se pudo confirmar esta etapa. Revisa el consumo antes de iniciar otra apertura.',leaseUntil:Timestamp.fromMillis(0),updatedAt:Timestamp.now()})});
 }
 return videoJobResult((await getVideoJob(id,uid,{db})).job);
}
export async function uploadOpeningVideo(url,id,{env=process.env,fetcher=fetch}={}){
 const source=resourceUrl(url),cloud=env.CLOUDINARY_CLOUD_NAME,key=env.CLOUDINARY_API_KEY,secret=env.CLOUDINARY_API_SECRET;
 if(r2Configured(env)){const response=await fetcher(source,{redirect:'error',signal:AbortSignal.timeout(60000)});if(!response.ok||!response.headers.get('content-type')?.startsWith('video/')||Number(response.headers.get('content-length'))>150000000)throw new AppError('No se pudo recuperar el video generado.',502);const body=Buffer.from(await response.arrayBuffer());if(body.length<12||body.toString('ascii',4,8)!=='ftyp')throw new AppError('El proveedor no entregó un video MP4 válido.',502);if(body.length>150000000)throw new AppError('El video generado es demasiado grande.',413);const asset=await putR2Buffer(body,{key:'generated/video-openings/'+id+'.mp4',contentType:'video/mp4',env});return asset.url;}
 assertCloudinaryAllowed(env);
 if(!cloud||!key||!secret)throw new AppError('Configura Cloudinary para guardar el video.',503);
 const params={folder:'momently-events/video-openings',public_id:id,overwrite:'false',timestamp:String(Math.floor(Date.now()/1000)),transformation:'f_mp4,vc_h264,q_auto:good,ac_none'};
 const form=new FormData();form.set('file',source);for(const[k,v]of Object.entries(params))form.set(k,v);form.set('api_key',key);form.set('signature',createHash('sha1').update(Object.keys(params).sort().map(k=>k+'='+params[k]).join('&')+secret).digest('hex'));
 const response=await fetcher(`https://api.cloudinary.com/v1_1/${cloud}/video/upload`,{method:'POST',body:form,redirect:'error',signal:AbortSignal.timeout(60000)}),result=await response.json();
 if(!response.ok||result.public_id!==params.folder+'/'+id||result.resource_type!=='video'||!String(result.secure_url).startsWith(`https://res.cloudinary.com/${cloud}/video/upload/`))throw new AppError('El video está generado, pero no pudo guardarse en Cloudinary. Continúa este mismo trabajo sin regenerarlo.',502);
 return result.secure_url;
}
