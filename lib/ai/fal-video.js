import 'server-only';
import {AppError} from '../errors.js';
export const FAL_ENVELOPE_MODEL='fal-ai/kling-video/v2.5-turbo/pro/image-to-video';
export function falVideoSettings(env=process.env){return {configured:Boolean(env.FAL_KEY?.trim()),provider:'fal.ai',model:FAL_ENVELOPE_MODEL,durationSeconds:5}}

// Read-only platform endpoint: never starts inference or sends invitation data.
export async function checkFalVideoConnection({env=process.env,fetcher=fetch}={}) {
 const token=env.FAL_KEY;
 if(!token?.trim())throw new AppError('Falta FAL_KEY en este servidor. Añádela en las variables de Momently y vuelve a desplegar.',503,'fal_missing_key');
 if(token!==token.trim()||/\s/.test(token))throw new AppError('FAL_KEY contiene espacios o saltos de línea. Copia la clave completa sin espacios.',503,'fal_invalid_key');
 let response;
 try{response=await fetcher('https://api.fal.ai/v1/models/pricing?'+new URLSearchParams({endpoint_id:FAL_ENVELOPE_MODEL}),{headers:{Authorization:'Key '+token},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)})}
 catch{throw new AppError('No se pudo conectar con fal.ai. No se inició ninguna generación.',502,'fal_unreachable')}
 if(response.status===401)throw new AppError('fal.ai rechazó la clave. Comprueba FAL_KEY y vuelve a desplegar.',502,'fal_unauthorized');
 if(response.status===403)throw new AppError('fal.ai no permite consultar con esta clave. Revisa sus permisos API y el estado de la cuenta.',502,'fal_forbidden');
 if(response.status===429)throw new AppError('fal.ai limitó temporalmente la consulta. No se inició ninguna generación.',503,'fal_rate_limited');
 if(!response.ok)throw new AppError('fal.ai no pudo verificar la conexión. No se inició ninguna generación.',502,'fal_unavailable');
 const body=await response.json().catch(()=>null);
 const price=body?.prices?.find(item=>item.endpoint_id===FAL_ENVELOPE_MODEL);
 if(!price||typeof price.unit_price!=='number'||!Number.isFinite(price.unit_price)||price.unit_price<0||typeof price.unit!=='string'||typeof price.currency!=='string')throw new AppError('fal.ai devolvió una respuesta de precios inesperada.',502,'fal_invalid_response');
 return {ok:true,...falVideoSettings(env),price:{unitPrice:price.unit_price,unit:price.unit,currency:price.currency},generationStarted:false};
}
