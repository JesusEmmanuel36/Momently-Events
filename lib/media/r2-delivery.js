import {cloudinaryDisabled} from './provider-policy.js';
import {AppError} from '../errors.js';
import 'server-only';
import encryptedManifest from './generated/r2-map.json' with {type:'json'};
import {decryptMediaManifest} from './r2-manifest-crypto.js';
let manifest={entries:{},baseUrl:''};
if(process.env.R2_SECRET_ACCESS_KEY){try{manifest=decryptMediaManifest(encryptedManifest,process.env.R2_SECRET_ACCESS_KEY);}catch{console.error('R2 media index could not be read; re-export the map after rotating R2 credentials.');}}
export const r2ManifestAvailable=Object.keys(manifest.entries).length>0;
import sharp from 'sharp';
import {createHash} from 'node:crypto';
import {isR2Source} from './source.js';
import {r2Configured,r2Settings,putR2Buffer,GetObjectCommand,HeadObjectCommand} from './r2.js';
export const migratedMedia=manifest.entries;
export function migratedSource(src){const direct=manifest.entries[src];if(direct)return direct;
 if(typeof src==='string'&&src.includes('/video/upload/f_mp3/')){const base=manifest.entries[src.replace('/video/upload/f_mp3/','/video/upload/')];if(base?.format==='mp3')return base;}return null;}
export function r2OriginalUrl(src){if(process.env.R2_DELIVERY==='off'&&!cloudinaryDisabled())return src;const item=migratedSource(src);if(!item&&cloudinaryDisabled()&&/^https:\/\/res\.cloudinary\.com\//.test(src||''))throw new AppError('Falta la copia verificada de este archivo en Cloudflare.',503,'r2_asset_unmapped');return item?manifest.baseUrl+'/'+item.key:src;}
const widths=[480,800,1200,1600];
export async function resolveR2Delivery(src,width,{env=process.env}={}){
 const item=migratedSource(src),own=isR2Source(src);
 if(!item&&!own&&cloudinaryDisabled(env)&&/^https:\/\/res\.cloudinary\.com\//.test(src||''))throw new AppError('Falta la copia verificada de este archivo en Cloudflare.',503,'r2_asset_unmapped');
 if((env.R2_DELIVERY==='off'&&!cloudinaryDisabled(env))||(!item&&!own))return src;
 const original=item?manifest.baseUrl+'/'+item.key:src;
 if(!width||!r2Configured(env)||!/\.(?:jpe?g|png|webp|avif)$/i.test(original))return original;
 const selected=widths.find(w=>w>=Number(width))||1600,key=item?.key||new URL(src).pathname.slice(1);
 if(key.startsWith('generated/responsive/'))return original;
 const derivative=`generated/responsive/v1/${createHash('sha256').update(key).digest('hex')}/${selected}.webp`;
 const settings=r2Settings(env);
 try{
  try{const head=await settings.client.send(new HeadObjectCommand({Bucket:settings.bucket,Key:derivative}),{abortSignal:AbortSignal.timeout(8000)});return item&&head.ContentLength>=item.bytes?original:settings.baseUrl+'/'+derivative;}catch(e){if(e.$metadata?.httpStatusCode!==404)throw e;}
  const head=await settings.client.send(new HeadObjectCommand({Bucket:settings.bucket,Key:key}),{abortSignal:AbortSignal.timeout(8000)});
  if(head.ContentLength>25_000_000||!/^image\/(jpeg|png|webp|avif)$/.test(head.ContentType||''))return original;
  const response=await settings.client.send(new GetObjectCommand({Bucket:settings.bucket,Key:key}),{abortSignal:AbortSignal.timeout(20000)}),body=Buffer.from(await response.Body.transformToByteArray());
  const metadata=await sharp(body,{limitInputPixels:80_000_000,animated:true}).metadata();if((metadata.pages||1)>1)return original;
  const resized=await sharp(body,{limitInputPixels:80_000_000}).rotate().resize({width:selected,withoutEnlargement:true}).webp({quality:85,alphaQuality:100,effort:4}).toBuffer();
  if(resized.length>=body.length)return original;
  try{await putR2Buffer(resized,{key:derivative,contentType:'image/webp',env});}catch(error){if(error.status!==409&&error.$metadata?.httpStatusCode!==412)throw error;}
  return settings.baseUrl+'/'+derivative;
 }catch{return original;}finally{settings.client.destroy();}
}
