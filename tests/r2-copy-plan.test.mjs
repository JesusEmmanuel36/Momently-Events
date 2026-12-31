import test from 'node:test';import assert from 'node:assert/strict';
import {copyAssetPlan} from '../lib/media/r2-copy-plan.js';
const asset={id:'abc123',url:'https://res.cloudinary.com/demo/video/upload/v123/events/song.mp3',resourceType:'video',deliveryType:'upload',format:'mp3',bytes:2000,publicId:'events/song'};
test('preserves public library originals including audio, and keys distinct source versions separately',()=>{
 const p=copyAssetPlan(asset,'demo');assert.equal(p.contentType,'audio/mpeg');assert.equal(p.source,asset.url);assert.notEqual(p.key,copyAssetPlan({...asset,url:asset.url.replace('v123','v456')},'demo').key);
 assert.equal(copyAssetPlan({...asset,resourceType:'image',format:'gif',url:asset.url.replace('/video/','/image/')},'demo').contentType,'image/gif');
});
test('rejects special, signed, foreign and invalid source paths rather than making them public',()=>{
 for(const change of [{deliveryType:'private'},{url:asset.url+'?token=secret'},{url:asset.url.replace('/demo/','/foreign/')},{url:asset.url.replace('/v123/','/q_auto/v123/')},{id:'../bad'},{bytes:0}])assert.equal(copyAssetPlan({...asset,...change},'demo'),null);
 const raw=copyAssetPlan({...asset,resourceType:'raw',format:'pdf',url:asset.url.replace('/video/','/raw/')},'demo');assert.equal(raw.attachment,true);
});

test('verifies compressed CDN responses without Content-Length using decoded content hash',async()=>{
 const {verifyPublicCopy}=await import('../lib/media/r2-copy-plan.js');const {createHash}=await import('node:crypto');
 const body=Buffer.from('<svg>example</svg>'),options={url:'https://media.example.com/test.svg',bytes:body.length,sha256:createHash('sha256').update(body).digest('hex'),contentType:'image/svg+xml'};let gets=0;
 const fetcher=async(url,{method})=>{if(method==='HEAD')return new Response(null,{headers:{'content-type':'image/svg+xml','content-encoding':'br'}});gets++;return new Response(body,{headers:{'content-type':'image/svg+xml'}});};
 await verifyPublicCopy({...options,fetcher});assert.equal(gets,1);
 await assert.rejects(verifyPublicCopy({...options,sha256:'0'.repeat(64),fetcher}));
});
test('accepts exact HEAD sizes and rejects wrong delivery types',async()=>{
 const {verifyPublicCopy}=await import('../lib/media/r2-copy-plan.js');let calls=0;
 const options={url:'https://media.example.com/a.webp',bytes:10,sha256:'0'.repeat(64),contentType:'image/webp'};
 await verifyPublicCopy({...options,fetcher:async()=>{calls++;return new Response(null,{headers:{'content-type':'image/webp','content-length':'10'}});}});assert.equal(calls,1);
 await assert.rejects(verifyPublicCopy({...options,fetcher:async()=>new Response(null,{headers:{'content-type':'text/html','content-length':'10'}})}));
});
