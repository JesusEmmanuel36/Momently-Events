import 'server-only';
import {ValidationError} from '../errors.js';
import {r2Settings,ListObjectsV2Command} from '../media/r2.js';
import {migratedMedia} from '../media/r2-delivery.js';
const legacy=Object.entries(migratedMedia).filter(([,p])=>p.resourceType==='image');
export async function listR2GuestPhotos(cursor='',{env=process.env,event}={}){
 let page={v:1,l:0,r:null};
 if(cursor){try{page=JSON.parse(Buffer.from(cursor,'base64url').toString());if(page.v!==1||!Number.isInteger(page.l)||page.l<0||page.l>100000||!(page.r===null||typeof page.r==='string'&&page.r.length<1800))throw Error();}catch{throw new ValidationError('Página de fotos inválida.');}}
 const settings=r2Settings(env),old=legacy.filter(([,p])=>p.publicId?.startsWith(event.folder+'/')).sort((a,b)=>a[1].publicId.localeCompare(b[1].publicId));
 const photos=old.slice(page.l,page.l+30).map(([source,p])=>({id:p.key,url:settings.baseUrl+'/'+p.key,thumbnail:'/api/media/delivery?'+new URLSearchParams({src:source,w:'480'})}));
 page.l+=photos.length;let next,listed=false;
 try{
  if(photos.length<30){listed=true;const result=await settings.client.send(new ListObjectsV2Command({Bucket:settings.bucket,Prefix:'guest-photos/'+event.folder+'/',MaxKeys:30-photos.length,...(page.r?{ContinuationToken:page.r}:{})}));
   for(const object of result.Contents||[]){if(!object.Key.endsWith('.jpg'))continue;const url=settings.baseUrl+'/'+object.Key;photos.push({id:object.Key,url,thumbnail:'/api/media/delivery?'+new URLSearchParams({src:url,w:'480'})});}
   next=result.NextContinuationToken||null;page.r=next;
  }
  const hasMore=page.l<old.length||Boolean(next)||!listed;
  return {photos:photos.map(p=>({...p,download:'/api/media/delivery?'+new URLSearchParams({src:p.url,download:'1'})})),nextCursor:hasMore?Buffer.from(JSON.stringify(page)).toString('base64url'):null};
 }finally{settings.client.destroy();}
}
