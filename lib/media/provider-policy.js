// A missing R2 asset must never silently start billing Cloudinary again.
export function cloudinaryDisabled(env=process.env){
 if(env.CLOUDINARY_DISABLED==='false')return false;
 return env.CLOUDINARY_DISABLED==='true'||Boolean(env.R2_PUBLIC_BASE_URL);
}
export function assertCloudinaryAllowed(env=process.env){if(cloudinaryDisabled(env)){const error=Error('Cloudinary está desactivado. Revisa la configuración y el mapa de Cloudflare.');error.status=503;error.code='cloudinary_disabled';throw error;}}
