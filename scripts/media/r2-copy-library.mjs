// Bulk copy of the connected, public Cloudinary upload library. No AI calls,
// Firebase writes, source deletion, URL activation or public inventory uploads.
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readFile,writeFile,rename,mkdir,open,unlink,access,statfs} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {S3Client,HeadObjectCommand,PutObjectCommand,GetObjectCommand} from '@aws-sdk/client-s3';
import {copyAssetPlan,verifyPublicCopy} from '../../lib/media/r2-copy-plan.js';
const root=fileURLToPath(new URL('../../',import.meta.url));
createRequire(import.meta.url)('@next/env').loadEnvConfig(root);
const args=process.argv.slice(2),apply=args.includes('--apply');
const option=(name,fallback)=>{const i=args.indexOf(name);return i<0?fallback:args[i+1];};
const concurrency=Number(option('--concurrency','4')),limit=Number(option('--limit','100000'));
if(!Number.isInteger(concurrency)||concurrency<1||concurrency>6||!Number.isInteger(limit)||limit<1)throw Error('Invalid concurrency or limit');
const state=path.join(root,'.media-migration'),folder=path.join(state,'library'),receipts=path.join(folder,'receipts'),cache=path.join(folder,'cache');
const assets=JSON.parse(await readFile(path.join(state,'inventory/cloudinary-originals.json'),'utf8'));
const Bucket=process.env.R2_BUCKET?.trim(),account=process.env.R2_ACCOUNT_ID?.trim(),base=process.env.R2_PUBLIC_BASE_URL?.trim().replace(/\/$/,'');
if(!Bucket||!/^[a-f0-9]{32}$/i.test(account||'')||!process.env.R2_ACCESS_KEY_ID?.trim()||!process.env.R2_SECRET_ACCESS_KEY?.trim())throw Error('Missing R2 configuration');
const parsed=new URL(base||'https://invalid.invalid');
if(!base||parsed.protocol!=='https:'||parsed.pathname!=='/'||parsed.username||parsed.password||parsed.search||parsed.hash)throw Error('Invalid public base URL');
const plans=assets.map(asset=>copyAssetPlan(asset,process.env.CLOUDINARY_CLOUD_NAME)).filter(Boolean);
const report={dryRun:!apply,eligible:plans.length,review:assets.length-plans.length,originalBytes:plans.reduce((n,a)=>n+a.bytes,0),concurrency};
console.log(JSON.stringify(report));
if(!apply)process.exit(0);
await mkdir(folder,{recursive:true,mode:0o700});await mkdir(receipts,{recursive:true,mode:0o700});await mkdir(cache,{recursive:true,mode:0o700});
const targetPath=path.join(folder,'destination.json'),destination={bucket:Bucket,publicBaseUrl:base};
try{const previous=JSON.parse(await readFile(targetPath,'utf8'));if(JSON.stringify(previous)!==JSON.stringify(destination))throw Error('Migration destination changed');}catch(error){if(error.code!=='ENOENT')throw error;await writeFile(targetPath,JSON.stringify(destination),{mode:0o600,flag:'wx'});}
const lockPath=path.join(folder,'copy.lock');
const lock=await open(lockPath,'wx',0o600).catch(error=>{if(error.code==='EEXIST')throw Error('Another migration is running or left a lock; inspect the saved PID first');throw error;});
const client=new S3Client({region:'auto',endpoint:`https://${account}.r2.cloudflarestorage.com`,credentials:{accessKeyId:process.env.R2_ACCESS_KEY_ID.trim(),secretAccessKey:process.env.R2_SECRET_ACCESS_KEY.trim()},maxAttempts:2});
const hash=body=>createHash('sha256').update(body).digest('hex');
const status={state:'starting',pid:process.pid,startedAt:new Date().toISOString(),total:plans.length,verified:0,verifiedBytes:0,failed:0,remaining:plans.length,concurrency,deliveryChanged:false};
async function atomic(file,value){const temp=file+'.tmp';await writeFile(temp,JSON.stringify(value,null,2),{mode:0o600});await rename(temp,file);}
let statusQueue=Promise.resolve();
function checkpoint(){const snapshot={...status,updatedAt:new Date().toISOString()};statusQueue=statusQueue.then(()=>atomic(path.join(folder,'progress.json'),snapshot));return statusQueue;}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let stopping=false,systemFailures=0;
process.on('SIGTERM',()=>{stopping=true;});process.on('SIGINT',()=>{stopping=true;});
function httpError(code){const error=Error(`HTTP ${code}`);error.status=code;return error;}

async function cachedOriginal(plan){
 const file=path.join(cache,plan.cacheId+'.bin');
 try{const body=await readFile(file);if(body.length!==plan.bytes)throw Error('Local cache mismatch');return body;}catch(error){if(error.code!=='ENOENT')throw error;}
 const response=await fetch(plan.source,{redirect:'error',signal:AbortSignal.timeout(180000)});if(!response.ok)throw httpError(response.status);
 const parts=[];let length=0;for await(const part of response.body){length+=part.length;if(length>plan.bytes)throw Error('Source exceeds inventoried size');parts.push(part);}
 const body=Buffer.concat(parts);if(body.length!==plan.bytes)throw Error('Source changed since inventory');
 await writeFile(file+'.part',body,{mode:0o600});await rename(file+'.part',file);return body;
}
async function copy(plan){
 const body=await cachedOriginal(plan),sha256=hash(body);let head;
 try{head=await client.send(new HeadObjectCommand({Bucket,Key:plan.key}),{abortSignal:AbortSignal.timeout(45000)});}catch(error){if(error.$metadata?.httpStatusCode!==404)throw error;}
 if(head&&(head.ContentLength!==body.length||head.Metadata?.sha256!==sha256))throw Error('Destination conflict; no object overwritten');
 if(!head)await client.send(new PutObjectCommand({Bucket,Key:plan.key,Body:body,ContentType:plan.contentType,CacheControl:'public,max-age=31536000,immutable',...(plan.attachment?{ContentDisposition:'attachment'}:{}),Metadata:{sha256},IfNoneMatch:'*'}),{abortSignal:AbortSignal.timeout(180000)});
 const copied=await client.send(new GetObjectCommand({Bucket,Key:plan.key}),{abortSignal:AbortSignal.timeout(180000)});
 if(hash(await copied.Body.transformToByteArray())!==sha256)throw Error('R2 SHA-256 mismatch');
 await verifyPublicCopy({url:base+'/'+plan.key,bytes:plan.bytes,sha256,contentType:plan.contentType});
 if(plan.resourceType==='video'){
  const last=Math.min(1023,plan.bytes-1),response=await fetch(base+'/'+plan.key,{headers:{Range:`bytes=0-${last}`},redirect:'error',signal:AbortSignal.timeout(30000)});
  if(response.status!==206||(await response.arrayBuffer()).byteLength!==last+1)throw Error('Audio/video Range verification failed');
 }
 await atomic(path.join(receipts,plan.cacheId+'.json'),{...plan,sha256,bucket:Bucket,publicBaseUrl:base,verifiedAt:new Date().toISOString()});
 // Delete only our temporary cache after the verified receipt is durable.
 await unlink(path.join(cache,plan.cacheId+'.bin')).catch(error=>{if(error.code!=='ENOENT')throw error;});
 try{await unlink(path.join(folder,'errors',plan.cacheId+'.json'));}catch(error){if(error.code!=='ENOENT')throw error;}
}
try{
 await lock.writeFile(JSON.stringify({pid:process.pid,startedAt:status.startedAt}));
 const pending=[];
 for(const plan of plans){let receipt;try{receipt=JSON.parse(await readFile(path.join(receipts,plan.cacheId+'.json'),'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
  if(receipt&&receipt.source===plan.source&&receipt.bytes===plan.bytes&&receipt.bucket===Bucket&&receipt.publicBaseUrl===base&&receipt.key===plan.key&&/^[a-f0-9]{64}$/.test(receipt.sha256)){status.verified++;status.verifiedBytes+=plan.bytes;}else pending.push(plan);
 }
 status.remaining=pending.length;
 const disk=await statfs(state),required=Math.max(0,...pending.map(a=>a.bytes))*concurrency+250_000_000;
 if(disk.bavail*disk.bsize<required)throw Error('Insufficient local free disk space for resumable source cache');
 status.state='running';await checkpoint();
 let cursor=0,completedThisRun=0;
 const selected=pending.slice(0,limit);
 async function worker(){
  while(!stopping&&cursor<selected.length){const plan=selected[cursor++];let failure;
   for(let attempt=1;attempt<=3&&!stopping;attempt++){
    try{await copy(plan);failure=null;status.verified++;status.verifiedBytes+=plan.bytes;status.remaining--;completedThisRun++;systemFailures=0;break;}
    catch(error){failure=error;const code=error.status||error.$metadata?.httpStatusCode;
     if(code===401||code===403){stopping=true;break;}
     if(code&&code<500&&code!==429&&code!==408)break;
     if(attempt<3)await pause(code===429?30000:attempt*3000);
    }
   }
   if(failure){status.failed++;systemFailures++;await mkdir(path.join(folder,'errors'),{recursive:true,mode:0o700});await atomic(path.join(folder,'errors',plan.cacheId+'.json'),{assetId:plan.assetId,source:plan.source,code:failure.status||failure.$metadata?.httpStatusCode||failure.name||'Error',message:failure.message==='Source changed since inventory'?'Source changed since inventory':'Copy or verification failed; original delivery preserved',at:new Date().toISOString()});if(systemFailures>=8)stopping=true;}
   await checkpoint();
   if(completedThisRun%25===0||failure)console.log(JSON.stringify({verified:status.verified,total:status.total,failed:status.failed,remaining:status.remaining,verifiedMB:Math.round(status.verifiedBytes/1e6)}));
  }
 }
 await Promise.all(Array.from({length:concurrency},worker));
 status.state=stopping?'paused':status.failed?'completed_with_errors':status.remaining?'batch_completed':'completed';status.finishedAt=new Date().toISOString();await checkpoint();console.log(JSON.stringify(status));
}catch(error){status.state='failed';status.error=error.message?.startsWith('Insufficient')?error.message:'Migration stopped; inspect credentials, connectivity, disk and receipts';await checkpoint();console.error(status.error);process.exitCode=1;}
finally{await statusQueue;client.destroy();await lock.close();await unlink(lockPath);}
