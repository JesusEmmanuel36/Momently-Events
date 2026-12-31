import test from 'node:test';import assert from 'node:assert/strict';
import {encryptMediaManifest,decryptMediaManifest} from '../lib/media/r2-manifest-crypto.js';
test('server media index round-trips without publishing its URLs or secret',()=>{
 const secret='test-only-storage-key-'.repeat(3),value={version:1,baseUrl:'https://media.example.com',entries:{'https://res.cloudinary.com/demo/image/upload/a.jpg':{key:'photo.jpg'}}};
 const encrypted=encryptMediaManifest(value,secret),serialized=JSON.stringify(encrypted);
 assert.ok(!serialized.includes('res.cloudinary'));assert.ok(!serialized.includes(secret));assert.deepEqual(decryptMediaManifest(encrypted,secret),value);
 assert.throws(()=>decryptMediaManifest(encrypted,'different-test-key-'.repeat(3)));
 assert.throws(()=>decryptMediaManifest({...encrypted,tag:'0'.repeat(24)},secret));
});
