import {createRequire} from 'node:module';
import {encryptMediaManifest} from '../../lib/media/r2-manifest-crypto.js';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../../',import.meta.url));createRequire(import.meta.url)('@next/env').loadEnvConfig(root);
const folder=path.join(root,'.media-migration/library');
const destination=JSON.parse(await readFile(path.join(folder,'destination.json'),'utf8')),entries={};
for(const file of await readdir(path.join(folder,'receipts'))){
 if(!file.endsWith('.json'))continue;const r=JSON.parse(await readFile(path.join(folder,'receipts',file),'utf8'));
 if(r.bucket!==destination.bucket||r.publicBaseUrl!==destination.publicBaseUrl||!r.verifiedAt||!/^[a-f0-9]{64}$/.test(r.sha256)||!r.source.startsWith('https://res.cloudinary.com/')||!/^cloudinary\/(image|video|raw)\/[a-zA-Z0-9_-]+\/[a-f0-9]+\/original\.[a-z0-9]+$/.test(r.key))throw Error('Invalid verified receipt');
 entries[r.source]={key:r.key,bytes:r.bytes,sha256:r.sha256,contentType:r.contentType,publicId:r.publicId,resourceType:r.resourceType,format:r.format};
}
const target=path.join(root,'lib/media/generated/r2-map.json');
await writeFile(target,JSON.stringify(encryptMediaManifest({version:1,baseUrl:destination.publicBaseUrl,entries},process.env.R2_SECRET_ACCESS_KEY)));
console.log(JSON.stringify({entries:Object.keys(entries).length,bytes:Buffer.byteLength(JSON.stringify(entries)),target:'lib/media/generated/r2-map.json'}));
