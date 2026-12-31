import test from 'node:test';import assert from 'node:assert/strict';
import {cloudinaryUrls,cloudinaryInfo,collectMediaReferences} from '../lib/media/inventory.js';
test('extracts exact media URLs from nested design without treating unrelated links as assets',()=>{
 const url='https://res.cloudinary.com/demo/image/upload/v1/sobre.png',found=[];
 collectMediaReferences({cover:{html:`<img src="${url}">`,css:`a{background:url(${url})}`},gallery:[{url}],contact:'https://wa.me/123'},(u,p)=>found.push({u,p}));
 assert.equal(found.length,3);assert.ok(found.every(x=>x.u===url));assert.ok(found.some(x=>x.p==='publicData.gallery[0].url'));
 assert.deepEqual(cloudinaryUrls('https:\\/\\/res.cloudinary.com/demo/image/upload/v1/a.png'),['https://res.cloudinary.com/demo/image/upload/v1/a.png']);
});
test('special and private URLs are marked for review, never silently rewritten',()=>{
 assert.equal(cloudinaryInfo('https://res.cloudinary.com/demo/image/upload/v1/a.webp').requiresReview,false);
 for(const url of ['https://res.cloudinary.com/demo/image/upload/c_fill,w_500/v1/a.jpg','https://res.cloudinary.com/demo/image/private/v1/a.png','https://res.cloudinary.com/demo/image/upload/v1/a.png?token=x'])assert.equal(cloudinaryInfo(url).requiresReview,true);
 assert.equal(cloudinaryInfo('https://other.example/file.png'),null);
});
