import test from 'node:test';import assert from 'node:assert/strict';
import {isMediaSource,isR2Source,r2DeliveryUrl} from '../lib/media/source.js';
import {cloudinaryImage,cloudinaryAudio,selectSmallerMedia} from '../lib/media/cloudinary.js';
import {coverDocument} from '../lib/ai/cover-code.js';
import {artworkInputSchema} from '../lib/ai/artwork-prompts.js';
import {createRequire} from 'node:module';
createRequire(import.meta.url)('@next/env').loadEnvConfig(process.cwd());
const {migratedMedia,migratedSource,resolveR2Delivery}=await import('../lib/media/r2-delivery.js');
const cloud='https://res.cloudinary.com/demo/image/upload/v1/photo.png';
const owned='https://media.momentlymedia.com/uploads/images/123.png';
test('only owned Cloudflare resources are added to the existing image/media allowlist',()=>{
 assert.equal(isMediaSource(owned),true);assert.equal(artworkInputSchema.safeParse({prompt:'Una portada de prueba',referenceUrl:owned}).success,true);
 for(const value of ['https://media.momentlymedia.com.evil.test/uploads/images/a.png','http://media.momentlymedia.com/uploads/images/a.png','https://media.momentlymedia.com/uploads/images/a.png?secret=x','https://evil.test/a.png','https://media.momentlymedia.com/private/a.png'])assert.equal(isR2Source(value),false,value);
});
test('R2 uses the shared delivery route without downloading Cloudinary audio metadata',async()=>{
 process.env.NEXT_PUBLIC_R2_DELIVERY='on';
 try{assert.ok(cloudinaryImage(cloud).startsWith('/api/media/delivery?'));assert.equal(new URL('https://example.com'+cloudinaryImage(cloud)).searchParams.get('w'),'1200');
 const audio=cloud.replace('/image/','/video/').replace('.png','.mp3');let requests=0;assert.equal(await selectSmallerMedia(audio,'audio',{fetcher:()=>{requests++;throw Error();}}),cloudinaryAudio(audio));assert.equal(requests,0);
 assert.equal(r2DeliveryUrl('https://evil.test/a.png'),'https://evil.test/a.png');assert.equal(r2DeliveryUrl(cloud+'?token=private'),cloud+'?token=private');
 }finally{delete process.env.NEXT_PUBLIC_R2_DELIVERY;}
});
test('srcdoc supports absolute R2 delivery, full galleries and correct CSS query strings without losing CSP isolation',()=>{
 process.env.NEXT_PUBLIC_R2_DELIVERY='on';
 try{const cover={summary:'x',html:'<section><img src="{{COVER_IMAGE}}"></section><section data-gallery></section>',css:'section{background-image:url("{{COVER_IMAGE}}");color:#123}',warnings:[]};const html=coverDocument(cover,cloud,'https://example.test',{fullInvitation:true,gallery:[{url:owned,alt:'Foto'}]});
 assert.ok(html.includes('https://example.test/api/media/delivery?'));assert.ok(html.includes('media.momentlymedia.com'));assert.ok(html.includes('data-momently-gallery="['));assert.ok(html.includes("connect-src 'none'"));assert.ok(!html.match(/<style>([\s\S]*?)<\/style>/)[1].includes('&amp;w='));assert.ok(!html.includes('src="/api/media/'));
 }finally{delete process.env.NEXT_PUBLIC_R2_DELIVERY;}
});
test('verified map has all originals; unknown URLs and rollback preserve the stored source',async()=>{
 assert.ok(Object.keys(migratedMedia).length>=6812);
 const [source,item]=Object.entries(migratedMedia)[0];assert.equal(migratedSource(source),item);
 assert.equal(await resolveR2Delivery(source,null,{env:{}}),'https://media.momentlymedia.com/'+item.key);
 assert.equal(await resolveR2Delivery(source,null,{env:{R2_DELIVERY:'off',CLOUDINARY_DISABLED:'false'}}),source);
 assert.equal(await resolveR2Delivery(cloud,null,{env:{CLOUDINARY_DISABLED:'false'}}),cloud);
});

test('authored srcsets and SVG image links use R2 delivery while fallback sources remain original',()=>{
 process.env.NEXT_PUBLIC_R2_DELIVERY='on';
 try{const cover={summary:'x',html:`<section><img src="${cloud}" srcset="${cloud} 480w, ${cloud} 1200w"><svg><image href="${cloud}"/></svg></section>`,css:'section{color:#123}',warnings:[]};
 const html=coverDocument(cover,cloud,'https://example.test',{fullInvitation:true});
 assert.ok(!html.includes(`srcset="${cloud}`));assert.ok(!html.includes(`<image href="${cloud}`));assert.ok(html.includes(`data-media-original="${cloud}"`));
 }finally{delete process.env.NEXT_PUBLIC_R2_DELIVERY;}
});
