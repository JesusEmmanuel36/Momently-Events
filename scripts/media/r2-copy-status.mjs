import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const file=fileURLToPath(new URL('../../.media-migration/library/progress.json',import.meta.url));
try {
 const status=JSON.parse(await readFile(file,'utf8'));let running=false;
 try {process.kill(status.pid,0);running=true;}catch(error){if(error.code==='EPERM')running=null;}
 console.log(JSON.stringify({state:status.state,processRunning:running,verified:status.verified,total:status.total,percentage:status.total?Math.round(status.verified/status.total*1000)/10:0,verifiedGB:Math.round(status.verifiedBytes/1e7)/100,failed:status.failed,remaining:status.remaining,updatedAt:status.updatedAt,deliveryChanged:status.deliveryChanged},null,2));
} catch(error) {if(error.code==='ENOENT')console.log('La copia todavía no tiene registro de avance.');else throw error;}
