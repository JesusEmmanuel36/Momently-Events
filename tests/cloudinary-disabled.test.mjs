import test from 'node:test';import assert from 'node:assert/strict';
import {cloudinaryDisabled,assertCloudinaryAllowed} from '../lib/media/provider-policy.js';
import {mediaFallbackSource} from '../lib/media/source.js';
import {selectSmallerMedia} from '../lib/media/cloudinary.js';
import {coverDocument} from '../lib/ai/cover-code.js';
import {resolveR2Delivery} from '../lib/media/r2-delivery.js';
import {generateArtwork} from '../lib/ai/artwork-provider.js';
import {listGuestPhotos} from '../lib/event-photos/gallery.js';
const src='https://res.cloudinary.com/demo/image/upload/v1/picture.png';
test('configured R2 disables Cloudinary even when old credentials remain',()=>{
 assert.equal(cloudinaryDisabled({R2_PUBLIC_BASE_URL:'https://media.example.com'}),true);assert.throws(()=>assertCloudinaryAllowed({CLOUDINARY_DISABLED:'true'}),e=>e.status===503);
});
test('strict document policy and fallback images cannot request Cloudinary',async()=>{
 process.env.NEXT_PUBLIC_CLOUDINARY_DISABLED='true';
 try{const fallback=mediaFallbackSource(src);assert.ok(fallback.startsWith('/api/media/delivery?'));let calls=0;
 assert.ok((await selectSmallerMedia(src.replace('/image/','/video/').replace('.png','.mp3'),'audio',{fetcher:()=>{calls++;throw Error();}})).startsWith('/api/media/'));assert.equal(calls,0);
 const cover={summary:'Test',html:'<section><img src="{{COVER_IMAGE}}"></section><section data-gallery></section>',css:'section{color:#123}',warnings:[]};const doc=coverDocument(cover,src,'https://example.test',{fullInvitation:true,gallery:[{url:src,alt:'Photo'}]});const policy=doc.match(/http-equiv="Content-Security-Policy" content="([^"]+)/)[1];assert.ok(!policy.includes('res.cloudinary.com'));assert.ok(!doc.includes(`data-media-original="${src}"`));assert.ok(doc.includes('data-momently-gallery="['));
 }finally{delete process.env.NEXT_PUBLIC_CLOUDINARY_DISABLED;}
 await assert.rejects(resolveR2Delivery(src,null,{env:{CLOUDINARY_DISABLED:'true'}}),e=>e.code==='r2_asset_unmapped');
});
test('storage misconfiguration fails before paid generation or legacy gallery requests',async()=>{
 let calls=0;const fetcher=async()=>{calls++;throw Error('should not call')},env={CLOUDINARY_DISABLED:'true',OPENAI_API_KEY:'test',CLOUDINARY_CLOUD_NAME:'old',CLOUDINARY_API_KEY:'old',CLOUDINARY_API_SECRET:'old'};
 await assert.rejects(generateArtwork({prompt:'An invitation cover'},'test',{env,fetcher}),e=>e.code==='cloudinary_disabled');await assert.rejects(listGuestPhotos('',{env,fetcher}),e=>e.code==='cloudinary_disabled');assert.equal(calls,0);
});
