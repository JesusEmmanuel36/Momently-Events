import 'server-only';
import ffmpeg from 'ffmpeg-static';
import {spawn} from 'node:child_process';
import {mkdtemp,writeFile,readFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {r2Settings,putR2Buffer,GetObjectCommand,HeadObjectCommand} from './r2.js';
import {readConversionTicket} from './conversion-ticket.js';
import {AppError} from '../errors.js';
export function transcodeArgs(input,output,kind){
 const common=['-hide_banner','-loglevel','error','-nostdin','-y','-max_alloc','134217728','-threads','2','-protocol_whitelist','file,pipe','-format_whitelist','mp3,mpeg,mpegts,mpegvideo,mp2,aiff,asf','-i',input,'-threads','2'];
 return [...common,...(kind==='audio'?['-map','0:a:0','-vn','-c:a','libmp3lame','-b:a','160k']:['-map','0:v:0','-map','0:a:0?','-c:v','libx264','-preset','veryfast','-crf','23','-pix_fmt','yuv420p','-vf',"scale=w='min(iw,1920)':h='min(ih,1920)':force_original_aspect_ratio=decrease:force_divisible_by=2",'-c:a','aac','-b:a','128k','-movflags','+faststart']),'-map_metadata','-1',output];
}
export async function transcodeFile(input,output,kind,{timeoutMs=180000}={}){
 if(!ffmpeg)throw new AppError('El convertidor no está disponible en este servidor.',503);
 await new Promise((resolve,reject)=>{let expired=false;const child=spawn(ffmpeg,transcodeArgs(input,output,kind),{stdio:['ignore','ignore','ignore'],windowsHide:true});const timer=setTimeout(()=>{expired=true;child.kill('SIGKILL');},timeoutMs);
 child.once('error',()=>{clearTimeout(timer);reject(new AppError('No se pudo iniciar el convertidor.',503));});child.once('close',code=>{clearTimeout(timer);if(expired)reject(new AppError('La conversión tardó demasiado. El archivo original sigue guardado en R2.',504));else if(code!==0)reject(new AppError('No se pudo convertir este archivo. Revisa que sea un audio o video MPEG válido.',400));else resolve();});});
}
export async function completeR2Conversion(ticket,actorUid,{env=process.env}={}){
 const input=readConversionTicket(ticket,env.R2_SECRET_ACCESS_KEY,{actorUid}),settings=r2Settings(env),extension=input.kind==='audio'?'mp3':'mp4',key=input.key.replace(/\.[^.]+$/,'-converted.'+extension);let folder;
 try{
  try{const existing=await settings.client.send(new HeadObjectCommand({Bucket:settings.bucket,Key:key}));if(existing.Metadata?.sha256)return {url:settings.baseUrl+'/'+key,resourceType:'video',publicId:key};}catch(e){if(e.$metadata?.httpStatusCode!==404)throw e;}
  const original=await settings.client.send(new GetObjectCommand({Bucket:settings.bucket,Key:input.key}),{abortSignal:AbortSignal.timeout(30000)});
  if(original.ContentLength!==input.size)throw new AppError('El archivo no coincide con la carga autorizada.',400);
  folder=await mkdtemp(path.join(tmpdir(),'momently-media-'));const source=path.join(folder,'source.'+input.key.split('.').at(-1)),output=path.join(folder,'output.'+extension);
  await writeFile(source,await original.Body.transformToByteArray(),{mode:0o600});await transcodeFile(source,output,input.kind);
  if((await stat(output)).size>250_000_000)throw new AppError('El archivo convertido es demasiado grande.',413);
  return await putR2Buffer(await readFile(output),{key,contentType:input.kind==='audio'?'audio/mpeg':'video/mp4',env});
 }finally{settings.client.destroy();if(folder)await rm(folder,{recursive:true,force:true});}
}
