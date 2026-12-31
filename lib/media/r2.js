import {conversionTicket} from './conversion-ticket.js';
import 'server-only';
import {randomUUID,createHash} from 'node:crypto';
import {S3Client,PutObjectCommand,GetObjectCommand,HeadObjectCommand,ListObjectsV2Command} from '@aws-sdk/client-s3';
import {getSignedUrl} from '@aws-sdk/s3-request-presigner';
import {AppError} from '../errors.js';
export function r2Configured(env=process.env){return env.R2_STORAGE!=='off'&&Boolean(env.R2_ACCOUNT_ID&&env.R2_ACCESS_KEY_ID&&env.R2_SECRET_ACCESS_KEY&&env.R2_BUCKET&&env.R2_PUBLIC_BASE_URL);}
export function r2Settings(env=process.env){
 if(!r2Configured(env))throw new AppError('El almacenamiento R2 no está configurado.',503);
 const base=new URL(env.R2_PUBLIC_BASE_URL);if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash||!/^[a-f0-9]{32}$/i.test(env.R2_ACCOUNT_ID))throw new AppError('La configuración R2 no es válida.',503);
 return {bucket:env.R2_BUCKET,baseUrl:base.origin,client:new S3Client({region:'auto',endpoint:`https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,credentials:{accessKeyId:env.R2_ACCESS_KEY_ID,secretAccessKey:env.R2_SECRET_ACCESS_KEY},maxAttempts:2,requestChecksumCalculation:'WHEN_REQUIRED',responseChecksumValidation:'WHEN_REQUIRED'})};
}
export async function putR2Buffer(body,{key,contentType,env=process.env,immutable=true}={}){
 const settings=r2Settings(env),sha256=createHash('sha256').update(body).digest('hex');
 try{
  let head;try{head=await settings.client.send(new HeadObjectCommand({Bucket:settings.bucket,Key:key}));}catch(e){if(e.$metadata?.httpStatusCode!==404)throw e;}
  if(head){if(head.Metadata?.sha256!==sha256)throw new AppError('El archivo de destino ya existe con otro contenido.',409);}
  else await settings.client.send(new PutObjectCommand({Bucket:settings.bucket,Key:key,Body:body,ContentType:contentType,CacheControl:immutable?'public,max-age=31536000,immutable':'no-store',Metadata:{sha256},IfNoneMatch:'*'}));
  return {url:settings.baseUrl+'/'+key,publicId:key,resourceType:contentType.startsWith('image/')?'image':'video'};
 }finally{settings.client.destroy();}
}
const uploadFormats={images:{'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif'},audio:{'audio/mpeg':'mp3','audio/mp3':'mp3','audio/mp4':'m4a','audio/x-m4a':'m4a','audio/ogg':'ogg','audio/wav':'wav','audio/x-wav':'wav','audio/aac':'aac','audio/flac':'flac','audio/aiff':'aiff','audio/x-aiff':'aiff','audio/x-ms-wma':'wma'},video:{'video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'}};
export function uploadContentType(fileName,kind,type=''){
 const guessed={mp3:'audio/mpeg',m4a:'audio/mp4',ogg:'audio/ogg',wav:'audio/wav',aac:'audio/aac',flac:'audio/flac',mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',avif:'image/avif'}[String(fileName).split('.').at(-1).toLowerCase()];
 return uploadFormats[kind]?.[type]?type:uploadFormats[kind]?.[guessed]?guessed:null;
}
export async function signR2Upload({kind,fileName,contentType,size},{env=process.env,actorUid='system'}={}){
 const sourceExtension=String(fileName).split('.').at(-1).toLowerCase();
 const requiresConversion=['audio','video'].includes(kind)&&/^(mpeg|mpg|mpe|mpga|aiff|aif|wma)$/.test(sourceExtension);
 const type=requiresConversion?({aiff:'audio/aiff',aif:'audio/aiff',wma:'audio/x-ms-wma'}[sourceExtension]||(kind==='audio'?'audio/mpeg':'video/mpeg')):uploadContentType(fileName,kind,contentType),extension=requiresConversion?sourceExtension:uploadFormats[kind]?.[type];
 const maxBytes={images:15*1024*1024,audio:25*1024*1024,video:150*1024*1024}[kind];
 if(!extension||!Number.isSafeInteger(size)||size<1||size>maxBytes)throw new AppError('Formato o tamaño del archivo no permitido.',400);
 const settings=r2Settings(env),key=`uploads/${kind}/${randomUUID()}.${extension}`;
 const headers={'Content-Type':type,'Cache-Control':'public,max-age=31536000,immutable','If-None-Match':'*'};
 try{const uploadUrl=await getSignedUrl(settings.client,new PutObjectCommand({Bucket:settings.bucket,Key:key,ContentType:type,ContentLength:size,CacheControl:headers['Cache-Control'],IfNoneMatch:'*'}),{expiresIn:600,signableHeaders:new Set(['content-type','content-length','cache-control','if-none-match'])});return {...(requiresConversion?{requiresConversion:true,conversionTicket:conversionTicket({key,kind,size,owner:actorUid,expiresAt:Date.now()+1800000},env.R2_SECRET_ACCESS_KEY)}:{}),provider:'r2',method:'PUT',uploadUrl,headers,url:settings.baseUrl+'/'+key,publicId:key,resourceType:kind==='images'?'image':'video',maxBytes};}
 finally{settings.client.destroy();}
}
export {GetObjectCommand,HeadObjectCommand,ListObjectsV2Command};
