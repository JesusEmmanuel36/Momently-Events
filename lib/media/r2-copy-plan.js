import {createHash} from 'node:crypto';
const mimeTypes = {jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',avif:'image/avif',gif:'image/gif',svg:'image/svg+xml',mp3:'audio/mpeg',mp4:'video/mp4',m4a:'audio/mp4',ogg:'audio/ogg',wav:'audio/wav',webm:'video/webm',mov:'video/quicktime',pdf:'application/pdf'};
export function copyAssetPlan(asset, cloud) {
 if (!asset || !/^[a-zA-Z0-9_-]+$/.test(asset.id || '') || !['image','video','raw'].includes(asset.resourceType) || asset.deliveryType !== 'upload' || !Number.isSafeInteger(asset.bytes) || asset.bytes < 1 || asset.bytes > 250_000_000) return null;
 let url; try {url = new URL(asset.url);} catch {return null;}
 if(url.origin !== 'https://res.cloudinary.com' || url.username || url.password || url.search || url.hash || !url.pathname.startsWith(`/${cloud}/${asset.resourceType}/upload/`)) return null;
 const path=url.pathname.slice(`/${cloud}/${asset.resourceType}/upload/`.length);
 if(!/^v\d+\//.test(path) || path.split('/').some(part=>!part || part==='..' || /^s--/.test(part))) return null;
 const format = String(asset.format || asset.publicId?.split('.').at(-1) || '').toLowerCase();
 if(!/^[a-z0-9]{1,12}$/.test(format)) return null;
 const digest=createHash('sha256').update(asset.url).digest('hex');
 return {source:asset.url,assetId:asset.id,publicId:asset.publicId,resourceType:asset.resourceType,format,bytes:asset.bytes,
  key:`cloudinary/${asset.resourceType}/${asset.id}/${digest.slice(0,16)}/original.${format}`,
  cacheId:digest,contentType:mimeTypes[format] || 'application/octet-stream',attachment:asset.resourceType==='raw'};
}

// CDN compression may omit Content-Length (notably SVG). Verify decoded bytes
// instead of treating a missing length as a broken copy.
export async function verifyPublicCopy({url,bytes,sha256,contentType,fetcher=fetch}) {
 const request={redirect:'error',signal:AbortSignal.timeout(30000)};
 const response=await fetcher(url,{...request,method:'HEAD'});
 const fail=code=>{const error=Error('Public delivery verification failed');if(code)error.status=code;return error;};
 if(!response.ok)throw fail(response.status);
 if(response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!==contentType)throw fail();
 const length=response.headers.get('content-length');
 if(length!==null&&Number(length)===bytes)return;
 const bodyResponse=await fetcher(url,{...request,method:'GET',signal:AbortSignal.timeout(90000)});
 if(!bodyResponse.ok)throw fail(bodyResponse.status);
 if(bodyResponse.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!==contentType)throw fail();
 const chunks=[];let size=0;
 for await(const chunk of bodyResponse.body){size+=chunk.length;if(size>bytes)throw fail();chunks.push(chunk);}
 if(size!==bytes||createHash('sha256').update(Buffer.concat(chunks)).digest('hex')!==sha256)throw fail();
}
