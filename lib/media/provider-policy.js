import {AppError} from '../errors.js';
// A missing R2 asset must never silently start billing Cloudinary again.
export function cloudinaryDisabled(env=process.env){
 if(env.CLOUDINARY_DISABLED==='false')return false;
 return true;
}
export function assertCloudinaryAllowed(env=process.env){if(cloudinaryDisabled(env)){throw new AppError('Cloudinary está desactivado. Revisa la configuración y el mapa de Cloudflare.',503,'cloudinary_disabled');}}
