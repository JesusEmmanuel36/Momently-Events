import {createHmac,timingSafeEqual} from 'node:crypto';
import {AppError} from '../errors.js';
function signature(value,secret){if(!secret)throw new AppError('Falta la configuración R2.',503);return createHmac('sha256',secret).update('momently-media-conversion-v1:'+value).digest();}
export function conversionTicket(value,secret){const payload=Buffer.from(JSON.stringify(value)).toString('base64url');return payload+'.'+signature(payload,secret).toString('base64url');}
export function readConversionTicket(token,secret,{actorUid,now=Date.now()}={}){
 if(typeof token!=='string'||token.length>3000)throw new AppError('Solicitud de conversión inválida.',400);
 const parts=token.split('.');if(parts.length!==2)throw new AppError('Solicitud de conversión inválida.',400);
 const expected=signature(parts[0],secret),actual=Buffer.from(parts[1],'base64url');
 if(actual.length!==expected.length||!timingSafeEqual(actual,expected))throw new AppError('Solicitud de conversión inválida.',403);
 let v;try{v=JSON.parse(Buffer.from(parts[0],'base64url').toString());}catch{throw new AppError('Solicitud de conversión inválida.',400);}
 if(v.owner!==actorUid||!['audio','video'].includes(v.kind)||!Number.isSafeInteger(v.size)||v.size<1||v.size>({audio:25,video:150}[v.kind])*1024*1024||!Number.isFinite(v.expiresAt)||v.expiresAt<now||v.expiresAt>now+3600000||!new RegExp('^uploads/'+v.kind+'/[a-f0-9-]{36}\\.(mpeg|mpg|mpe|mpga|aiff|aif|wma)$').test(v.key||''))throw new AppError('La solicitud de conversión expiró o no corresponde a tu sesión.',403);
 return v;
}
