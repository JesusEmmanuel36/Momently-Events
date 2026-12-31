// No writes to Firebase/Cloudinary/R2. Local reports only; does not download media.
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {resolve,join,relative,extname} from 'node:path';
import {readdir,readFile,stat,mkdir,writeFile} from 'node:fs/promises';
import {cloudinaryUrls,cloudinaryInfo,collectMediaReferences} from '../../lib/media/inventory.js';
const root=fileURLToPath(new URL('../../',import.meta.url)),require=createRequire(import.meta.url);
require('@next/env').loadEnvConfig(root);
const args=process.argv.slice(2),withFirebase=args.includes('--firebase'),withCloudinary=args.includes('--cloudinary');
const outputIndex=args.indexOf('--out'),out=resolve(outputIndex>=0?args[outputIndex+1]:'/private/tmp/momently-media-inventory');
if(outputIndex>=0&&!args[outputIndex+1])throw Error('Indica una carpeta después de --out.');
const urls=new Map(),localFiles=[],assets=[],events=[],warnings=[];
function record(url,reference){const info=cloudinaryInfo(url);if(!info)return;let entry=urls.get(url);if(!entry){entry={url,...info,references:[]};urls.set(url,entry)}if(!entry.references.includes(reference))entry.references.push(reference)}
async function walk(directory,visit){let entries;try{entries=await readdir(directory,{withFileTypes:true})}catch(error){if(error.code==='ENOENT')return;throw error}for(const entry of entries){const path=join(directory,entry.name);if(entry.isDirectory())await walk(path,visit);else if(entry.isFile())await visit(path)}}
for(const directory of ['config','components','app','lib'])await walk(join(root,directory),async path=>{if(!/\.(?:js|jsx|ts|tsx|css|json)$/.test(path))return;const source=await readFile(path,'utf8');for(const url of cloudinaryUrls(source))record(url,'source:'+relative(root,path))});
await walk(join(root,'public'),async path=>{if(!/\.(?:png|jpe?g|webp|avif|gif|svg|mp3|wav|m4a|aac|ogg|mp4|mov|mpe?g|webm|pdf)$/i.test(path))return;localFiles.push({path:relative(join(root,'public'),path),bytes:(await stat(path)).size,extension:extname(path).toLowerCase()})});
if(withFirebase){
 const {initializeApp,cert}=require('firebase-admin/app'),{getFirestore,FieldPath}=require('firebase-admin/firestore');
 if(!process.env.FIREBASE_PROJECT_ID||!process.env.FIREBASE_CLIENT_EMAIL||!process.env.FIREBASE_PRIVATE_KEY)throw Error('Faltan credenciales locales de Firebase.');
 const db=getFirestore(initializeApp({credential:cert({projectId:process.env.FIREBASE_PROJECT_ID,clientEmail:process.env.FIREBASE_CLIENT_EMAIL,privateKey:process.env.FIREBASE_PRIVATE_KEY.replace(/\\+n/g,'\n')})}));
 let last;for(;;){let query=db.collection('events').select('slug','status','templateKey','publicData').orderBy(FieldPath.documentId()).limit(150);if(last)query=query.startAfter(last);const page=await query.get();if(page.empty)break;for(const doc of page.docs){const data=doc.data();let references=0;collectMediaReferences(data.publicData,(url,path)=>{record(url,`event:${doc.id}:${path}`);references++});events.push({id:doc.id,slug:data.slug||'',status:data.status||'',templateKey:data.templateKey||'',cloudinaryReferences:references})}last=page.docs.at(-1);console.log(`Eventos revisados: ${events.length}`);if(page.size<150)break}
}
if(withCloudinary){
 const cloud=process.env.CLOUDINARY_CLOUD_NAME,key=process.env.CLOUDINARY_API_KEY,secret=process.env.CLOUDINARY_API_SECRET;
 if(!cloud||!key||!secret)throw Error('Faltan credenciales locales de Cloudinary.');
 for(const type of ['image','video','raw']){let cursor;for(;;){const url=new URL(`https://api.cloudinary.com/v1_1/${cloud}/resources/${type}/upload`);url.searchParams.set('max_results','500');if(cursor)url.searchParams.set('next_cursor',cursor);
 const response=await fetch(url,{headers:{Authorization:'Basic '+Buffer.from(key+':'+secret).toString('base64')},signal:AbortSignal.timeout(60000)});
 if(!response.ok)throw Error(`Cloudinary ${type}: HTTP ${response.status}. No se modificó ningún archivo; vuelve a ejecutar el inventario más tarde.`);
 const body=await response.json();if(!Array.isArray(body.resources))throw Error('Respuesta de inventario inválida.');
 for(const asset of body.resources){assets.push({id:asset.asset_id,publicId:asset.public_id,resourceType:asset.resource_type,deliveryType:asset.type,format:asset.format||null,url:asset.secure_url,bytes:asset.bytes||0});if(asset.secure_url)record(asset.secure_url,'cloudinary-library')}
 console.log(`Archivos Cloudinary listados: ${assets.length}`);cursor=body.next_cursor;if(!cursor)break;
 }}
 warnings.push('Solo se listan recursos upload; enlaces privados, firmados y transformaciones especiales quedan señalados para revisión.');
}
const list=[...urls.values()].sort((a,b)=>a.url.localeCompare(b.url));
const summary={createdAt:new Date().toISOString(),readOnly:true,events:events.length,publishedEvents:events.filter(e=>e.status==='published').length,eventsWithCloudinary:events.filter(e=>e.cloudinaryReferences>0).length,uniqueCloudinaryUrls:list.length,specialUrls:list.filter(e=>e.requiresReview).length,cloudinaryOriginals:assets.length,cloudinaryOriginalBytes:assets.reduce((n,a)=>n+a.bytes,0),qrPhotoCandidates:assets.filter(a=>/guest-photos/.test(a.publicId)).length,localFileCandidates:localFiles.length,localBytes:localFiles.reduce((n,a)=>n+a.bytes,0),warnings:[...warnings,'Los archivos locales son candidatos completos de public; no implica que todos estén usados. No se copiaron originales ni derivados. No se cambiaron enlaces.']};
await mkdir(out,{recursive:true,mode:0o700});
for(const [name,data]of Object.entries({'summary.json':summary,'references.json':list,'events.json':events,'cloudinary-originals.json':assets,'local-files.json':localFiles}))await writeFile(join(out,name),JSON.stringify(data,null,2),{mode:0o600});
console.log(JSON.stringify(summary,null,2));console.log('Informes guardados en '+out);
