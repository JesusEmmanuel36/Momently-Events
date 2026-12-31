// Public delivery origin only. Never put R2 credentials in this module.
export const MEDIA_ORIGIN=(process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL||'https://media.momentlymedia.com').replace(/\/$/,'');
export function isR2Source(value,kind='any'){
 if(typeof value!=='string'||value.length>2000)return false;
 try{const url=new URL(value);if(url.origin!==MEDIA_ORIGIN||url.username||url.password||url.search||url.hash||/%|\\/.test(url.pathname)||url.pathname.split('/').includes('..'))return false;
 const path=url.pathname;
 if(!/^\/(?:cloudinary\/(?:image|video|raw)\/|uploads\/(?:images|audio|video)\/|generated\/|guest-photos\/)/.test(path))return false;
 if(kind==='image')return /\.(?:jpe?g|png|webp|avif|gif|svg)$/i.test(path);
 if(kind==='media')return /\.(?:mp3|mp4|m4a|aac|ogg|wav|flac|webm|mov|mpe?g|mpe|mpga|aiff?|wma)$/i.test(path);
 return true;}catch{return false;}
}
export function isMediaSource(value,kind='image'){
 if(isR2Source(value,kind))return true;
 return typeof value==='string'&&/^https:\/\/res\.cloudinary\.com\/[\w-]+\/(image|video)\/upload\//.test(value)&&(kind==='any'||value.includes(kind==='image'?'/image/upload/':'/video/upload/'));
}
export function isDeliverySource(value,kind='image'){
 return isMediaSource(value,kind)||(typeof value==='string'&&value.startsWith('/api/media/delivery?src='));
}
export function cloudinaryNetworkDisabled(){return process.env.NEXT_PUBLIC_CLOUDINARY_DISABLED==='true';}
export function mediaFallbackSource(src){return cloudinaryNetworkDisabled()&&/^https:\/\/res\.cloudinary\.com\//.test(src||'')?'/api/media/delivery?'+new URLSearchParams({src}):src;}
export function deliveryEnabled(){return process.env.NEXT_PUBLIC_R2_DELIVERY==='on';}
export function r2DeliveryUrl(src,{width}={}){
 if(cloudinaryNetworkDisabled()&&/^https:\/\/res\.cloudinary\.com\//.test(src||'')){const q=new URLSearchParams({src});if(width)q.set('w',String(width));return '/api/media/delivery?'+q;}
 if(typeof src!=='string'||/[?#\s\\<>"']/.test(src))return src;
 if(!deliveryEnabled()||(!isR2Source(src)&&!/^https:\/\/res\.cloudinary\.com\/[\w-]+\/(image|video)\/upload\/(?:f_mp3\/)?v\d+\//.test(src||'')))return src;
 const query=new URLSearchParams({src});if(width)query.set('w',String(width));return '/api/media/delivery?'+query;
}
