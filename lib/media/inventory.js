// Read-only inventory helpers. Keep exact source URLs; special transforms need review.
export function cloudinaryUrls(value){
 if(typeof value!=='string')return [];
 const normalized=value.replaceAll('\\/','/').replaceAll('&amp;','&').replaceAll('\\u0026','&');
 return [...new Set(normalized.match(/https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/(?:image|video|raw)\/(?:upload|authenticated|private)\/[^\s"'<>\\)]+/g)||[])];
}
export function collectMediaReferences(value,onUrl,path='publicData'){
 if(typeof value==='string'){for(const url of cloudinaryUrls(value))onUrl(url,path)}
 else if(Array.isArray(value))value.forEach((item,index)=>collectMediaReferences(item,onUrl,`${path}[${index}]`));
 else if(value&&typeof value==='object')for(const [key,item] of Object.entries(value))collectMediaReferences(item,onUrl,`${path}.${key}`);
}
export function cloudinaryInfo(url){
 const match=String(url).match(/^https:\/\/res\.cloudinary\.com\/([\w-]+)\/(image|video|raw)\/(upload|authenticated|private)\/(.+)$/);
 if(!match)return null;
 const path=match[4];return {cloud:match[1],resourceType:match[2],deliveryType:match[3],requiresReview:match[3]!=='upload'||/[?#]/.test(path)||path.split('/').some(part=>part.includes(',')||part.includes(':')||/^s--|^[a-z]{1,5}_/.test(part))};
}
