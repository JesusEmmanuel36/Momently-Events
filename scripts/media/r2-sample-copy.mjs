// Explicit small pilot only. Never changes stored event URLs or deletes source files.
import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';
import {readFile,writeFile,mkdir} from 'node:fs/promises';import {createHash} from 'node:crypto';
import {S3Client,PutObjectCommand,GetObjectCommand,HeadObjectCommand} from '@aws-sdk/client-s3';
const require=createRequire(import.meta.url);require('@next/env').loadEnvConfig(fileURLToPath(new URL('../../',import.meta.url)));
const folder='/private/tmp/momently-media-inventory',manifestPath=folder+'/r2-sample-manifest.json';
const hash=value=>createHash('sha256').update(value).digest('hex');
const assets=JSON.parse(await readFile(folder+'/cloudinary-originals.json','utf8')),references=JSON.parse(await readFile(folder+'/references.json','utf8'));
const used=new Set(references.filter(item=>item.references.some(ref=>ref.startsWith('event:'))).map(item=>item.url));
const eligible=assets.filter(item=>used.has(item.url)&&item.bytes>0&&item.bytes<=6000000);
const candidates=[eligible.find(a=>a.resourceType==='image'&&a.format==='webp'),eligible.find(a=>a.resourceType==='image'&&a.format==='png'),eligible.find(a=>a.resourceType==='video'&&a.format==='mp3')].filter(Boolean);
if(!process.argv.includes('--apply')){console.log(JSON.stringify({dryRun:true,files:candidates.map(({resourceType,format,bytes})=>({resourceType,format,bytes})),bytes:candidates.reduce((n,a)=>n+a.bytes,0)},null,2));process.exit(0)}
const account=process.env.R2_ACCOUNT_ID?.trim(),Bucket=process.env.R2_BUCKET?.trim();
if(!/^[a-f0-9]{32}$/i.test(account||'')||!Bucket||!process.env.R2_ACCESS_KEY_ID||!process.env.R2_SECRET_ACCESS_KEY)throw Error('Configura las cuatro variables de R2.');
const client=new S3Client({region:'auto',endpoint:`https://${account}.r2.cloudflarestorage.com`,credentials:{accessKeyId:process.env.R2_ACCESS_KEY_ID.trim(),secretAccessKey:process.env.R2_SECRET_ACCESS_KEY.trim()},maxAttempts:2});
let manifest={bucket:Bucket,files:[]};try{manifest=JSON.parse(await readFile(manifestPath,'utf8'))}catch(error){if(error.code!=='ENOENT')throw error}
if(manifest.bucket!==Bucket)throw Error('El manifiesto de prueba corresponde a otro bucket.');
await mkdir(folder,{recursive:true,mode:0o700});
try{for(const asset of candidates){
 if(!/^[a-zA-Z0-9_-]+$/.test(asset.id)||!/^\w+$/.test(asset.format))throw Error('Identidad de recurso inválida.');
 const source=new URL(asset.url);if(source.origin!==`https://res.cloudinary.com`||!source.pathname.startsWith('/'+process.env.CLOUDINARY_CLOUD_NAME+'/'))throw Error('La fuente no pertenece a la biblioteca conectada.');
 const Key=`cloudinary/${asset.resourceType}/${asset.id}/original.${asset.format}`;
 let head;try{head=await client.send(new HeadObjectCommand({Bucket,Key}))}catch(error){if(error.$metadata?.httpStatusCode!==404)throw error}
 const previous=manifest.files.find(file=>file.source===asset.url&&file.key===Key);
 if(head){if(!previous||previous.sha256!==head.Metadata?.sha256||previous.bytes!==head.ContentLength)throw Error('El destino ya existe y requiere revisión. No se sobrescribió.');console.log('Ya verificado: '+asset.resourceType+'/'+asset.format);continue}
 const response=await fetch(asset.url,{redirect:'error',signal:AbortSignal.timeout(90000)});if(!response.ok)throw Error('Cloudinary no pudo entregar el recurso de prueba.');
 if(Number(response.headers.get('content-length'))>6000000)throw Error('Recurso mayor que el límite de prueba.');
 const body=Buffer.from(await response.arrayBuffer());if(body.length>6000000)throw Error('Recurso mayor que el límite de prueba.');if(body.length!==asset.bytes)throw Error('El tamaño del original cambió desde el inventario.');
 const sha256=hash(body),ContentType=asset.format==='mp3'?'audio/mpeg':asset.format==='png'?'image/png':'image/webp';
 await client.send(new PutObjectCommand({Bucket,Key,Body:body,ContentType,CacheControl:'public,max-age=31536000,immutable',Metadata:{sha256},IfNoneMatch:'*'}));
 const read=await client.send(new GetObjectCommand({Bucket,Key}));if(hash(await read.Body.transformToByteArray())!==sha256)throw Error('La copia no pasó la verificación SHA-256.');
 manifest.files.push({source:asset.url,key:Key,bytes:body.length,sha256,verifiedAt:new Date().toISOString(),resourceType:asset.resourceType,format:asset.format});
 await writeFile(manifestPath,JSON.stringify(manifest,null,2),{mode:0o600});console.log(`Copiado y verificado: ${asset.resourceType}/${asset.format}, ${body.length} bytes`);
}
const audio=manifest.files.find(file=>file.format==='mp3');if(audio){const range=await client.send(new GetObjectCommand({Bucket,Key:audio.key,Range:'bytes=0-1023'}));const bytes=await range.Body.transformToByteArray();if(range.$metadata.httpStatusCode!==206||bytes.length!==1024||range.ContentType!=='audio/mpeg')throw Error('El audio no pasó la prueba de lectura parcial.');console.log('Audio: tipo MIME y lectura parcial (Range/206) correctos.')}
console.log('Prueba terminada. No se cambiaron enlaces ni se borraron archivos.')}finally{client.destroy()}
