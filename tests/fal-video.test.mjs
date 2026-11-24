import test from 'node:test';import assert from 'node:assert/strict';
import {checkFalVideoConnection,falVideoSettings,FAL_ENVELOPE_MODEL} from '../lib/ai/fal-video.js';
test('missing or malformed keys fail before any network request',async()=>{
 let calls=0;const fetcher=async()=>{calls++;throw Error('unexpected')};
 for(const env of [{},{FAL_KEY:' abc '},{FAL_KEY:'a\nb'}])await assert.rejects(checkFalVideoConnection({env,fetcher}));
 assert.equal(calls,0);assert.equal(falVideoSettings({}).configured,false);
});
test('connection check only reads pricing and returns no credentials or provider internals',async()=>{
 const result=await checkFalVideoConnection({env:{FAL_KEY:'private-test-key'},fetcher:async(url,options)=>{
  assert.equal(new URL(url).origin,'https://api.fal.ai');assert.equal(new URL(url).pathname,'/v1/models/pricing');assert.equal(new URL(url).searchParams.get('endpoint_id'),FAL_ENVELOPE_MODEL);
  assert.equal(options.method,undefined);assert.equal(options.body,undefined);assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,'Key private-test-key');
  return Response.json({prices:[{endpoint_id:FAL_ENVELOPE_MODEL,unit_price:0.07,unit:'second',currency:'USD',secret:'unexpected-secret'}]});
 }});
 assert.equal(result.generationStarted,false);assert.equal(result.price.unitPrice,0.07);assert.ok(!JSON.stringify(result).includes('secret'));assert.ok(!JSON.stringify(result).includes('private-test-key'));
});
test('provider errors are classified without exposing response bodies',async()=>{
 for(const [status,code]of [[401,'fal_unauthorized'],[403,'fal_forbidden'],[429,'fal_rate_limited'],[500,'fal_unavailable']])await assert.rejects(checkFalVideoConnection({env:{FAL_KEY:'key'},fetcher:async()=>Response.json({secret:'hidden'},{status})}),error=>error.code===code&&!error.message.includes('hidden'));
 await assert.rejects(checkFalVideoConnection({env:{FAL_KEY:'key'},fetcher:async()=>{throw Error('key')}}),error=>error.code==='fal_unreachable');
});
test('invalid pricing is not reported as verified',async()=>{
 await assert.rejects(checkFalVideoConnection({env:{FAL_KEY:'key'},fetcher:async()=>Response.json({prices:[]})}),error=>error.code==='fal_invalid_response');
});
