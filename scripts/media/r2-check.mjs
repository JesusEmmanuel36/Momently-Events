import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {S3Client,ListObjectsV2Command,PutObjectCommand,GetObjectCommand} from '@aws-sdk/client-s3';
const require=createRequire(import.meta.url);require('@next/env').loadEnvConfig(fileURLToPath(new URL('../../',import.meta.url)));
try{
 const names=['R2_ACCOUNT_ID','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY','R2_BUCKET'];
 for(const name of names)if(!process.env[name]?.trim())throw Error('Falta '+name+' en .env.local');
 if(!/^[a-f0-9]{32}$/i.test(process.env.R2_ACCOUNT_ID.trim()))throw Error('R2_ACCOUNT_ID debe contener solo el identificador de 32 caracteres, no una URL.');
 const Bucket=process.env.R2_BUCKET.trim();
 const client=new S3Client({region:'auto',endpoint:`https://${process.env.R2_ACCOUNT_ID.trim()}.r2.cloudflarestorage.com`,credentials:{accessKeyId:process.env.R2_ACCESS_KEY_ID.trim(),secretAccessKey:process.env.R2_SECRET_ACCESS_KEY.trim()},maxAttempts:2});
 await client.send(new ListObjectsV2Command({Bucket,MaxKeys:1}));console.log('Conexión y lectura del bucket: correctas.');
 if(process.argv.includes('--write-check')){
 const body=Buffer.from(JSON.stringify({purpose:'Momently R2 connectivity check',createdAt:new Date().toISOString()})),Key='migration-checks/connectivity.json';
 await client.send(new PutObjectCommand({Bucket,Key,Body:body,ContentType:'application/json',CacheControl:'no-store'}));
 const read=await client.send(new GetObjectCommand({Bucket,Key}));const bytes=await read.Body.transformToByteArray();
 if(createHash('sha256').update(body).digest('hex')!==createHash('sha256').update(bytes).digest('hex'))throw Error('El archivo de prueba no coincide.');
 console.log('Escritura y lectura verificadas por SHA-256. Archivo de comprobación privado: '+Key);
 }
 client.destroy();
}catch(error){console.error(error.message?.startsWith('Falta ')||error.message?.startsWith('R2_ACCOUNT_ID')?error.message:`R2: ${error.name||'Error'} (HTTP ${error.$metadata?.httpStatusCode||'sin respuesta'}). Verifica cuenta, bucket y permisos Object Read & Write.`);process.exitCode=1}
