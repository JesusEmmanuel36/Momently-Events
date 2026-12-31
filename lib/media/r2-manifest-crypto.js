// Node-only authenticated encryption for the server's private media index.
import {createCipheriv,createDecipheriv,hkdfSync,randomBytes} from 'node:crypto';
const format='momently-r2-map/aes-256-gcm/v1';
function key(secret,salt){if(typeof secret!=='string'||secret.length<16)throw Error('R2 manifest key is unavailable');return hkdfSync('sha256',secret,salt,'momently-r2-media-manifest-v1',32);}
export function encryptMediaManifest(manifest,secret){
 const salt=randomBytes(32),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(secret,salt),iv);
 const data=Buffer.concat([cipher.update(JSON.stringify(manifest),'utf8'),cipher.final()]);
 return {format,salt:salt.toString('base64'),iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),data:data.toString('base64')};
}
export function decryptMediaManifest(envelope,secret){
 if(envelope?.format!==format||typeof envelope.data!=='string'||envelope.data.length>15_000_000)throw Error('Invalid encrypted media manifest');
 const salt=Buffer.from(envelope.salt||'','base64'),iv=Buffer.from(envelope.iv||'','base64'),tag=Buffer.from(envelope.tag||'','base64');
 if(salt.length!==32||iv.length!==12||tag.length!==16)throw Error('Invalid encrypted media manifest');
 const cipher=createDecipheriv('aes-256-gcm',key(secret,salt),iv);cipher.setAuthTag(tag);
 const value=JSON.parse(Buffer.concat([cipher.update(Buffer.from(envelope.data,'base64')),cipher.final()]).toString('utf8'));
 if(value.version!==1||!value.entries||typeof value.entries!=='object'||typeof value.baseUrl!=='string')throw Error('Invalid decrypted media manifest');
 return value;
}
