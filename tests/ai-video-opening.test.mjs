// Mocked old assets exercise video-job accounting without real provider calls.
process.env.CLOUDINARY_DISABLED='false';
import test from 'node:test';import assert from 'node:assert/strict';
import {artworkPrompt} from '../lib/ai/artwork-prompts.js';
import {Timestamp} from 'firebase-admin/firestore';
import {createVideoJob,advanceVideoJob,getVideoJob,falQueueUrl,uploadOpeningVideo} from '../lib/ai/video-opening-server.js';
import {videoOpeningSchema,openingReady,videoBodyDocument} from '../lib/ai/video-opening.js';
import {runV2Pipeline,v2SavePayload} from '../lib/ai/v2-pipeline.js';
import {aiPublishSchema} from '../lib/ai/publishing.js';
const id='12345678-1234-4123-8123-123456789abc',requestId='22345678-1234-4123-8123-123456789abc';
const image='https://res.cloudinary.com/test/image/upload/v1/frame.webp',video='https://res.cloudinary.com/test/video/upload/v1/open.mp4';
const valid={slug:'video-test-event',name1:'Ana',name2:'Luis',occasion:'Boda',dateLabel:'',eventDate:'',cover:{summary:'test',html:'<main><h1>Evento</h1></main>',css:'main{color:red}',warnings:[]},envelopeLayout:{openWidth:101,openBottom:4},features:{rsvp:false,passes:false,photos:false,photosLocked:true,maxCompanions:0}};
function fixture(){const data=new Map();let chain=Promise.resolve(),time=Date.now();const ref=path=>({path,id:path.split('/').at(-1),get:async()=>snapshot(path)}),snapshot=path=>({exists:data.has(path),data:()=>data.get(path)});const db={collection:name=>({doc:id=>ref(name+'/'+id)}),runTransaction:fn=>{const run=chain.then(async()=>{const writes=[];const value=await fn({get:async r=>snapshot(r.path),create:(r,v)=>writes.push(()=>{assert.ok(!data.has(r.path));data.set(r.path,v)}),update:(r,v)=>writes.push(()=>data.set(r.path,{...data.get(r.path),...v}))});writes.forEach(w=>w());return value});chain=run.catch(()=>{});return run}};
 const calls={artwork:0,submit:0,status:0,result:0,upload:0,check:0};
 const opts={db,clock:()=>time,env:{FAL_KEY:'fake-key'},check:async()=>{calls.check++;return {price:{unitPrice:.07,unit:'seconds',currency:'USD'}}},artwork:async()=>{calls.artwork++;return {url:image,model:'fake-image',cost:{usd:.01}}},fetcher:async(url,init)=>{
  if(init.method==='POST'){calls.submit++;const body=JSON.parse(init.body);assert.equal(body.duration,'5');assert.equal(body.image_url,image);assert.equal(body.tail_image_url,image);assert.equal(body.enable_safety_checker,true);assert.ok(body.prompt.includes('ULTRA-PHOTOREALISTIC'));assert.ok(body.negative_prompt.includes('morphing'));return Response.json({request_id:requestId,status_url:`https://queue.fal.run/fal-ai/kling-video/requests/${requestId}/status`,response_url:`https://queue.fal.run/fal-ai/kling-video/requests/${requestId}`})}
  if(url.endsWith('/status')){calls.status++;return Response.json({status:'COMPLETED'})}calls.result++;return Response.json({video:{url:'https://v3.fal.media/files/output.mp4'}});
 },upload:async()=>{calls.upload++;return video}};
 return {data,db,calls,opts,setTime:v=>time=v};}
test('video job is idempotent, ownership checked, and each successful paid phase is checkpointed',async()=>{
 const f=fixture();await createVideoJob({id,style:'Verde olivo y oro'},'admin',f.opts);await createVideoJob({id,style:'Verde olivo y oro'},'admin',f.opts);assert.equal(f.calls.check,1);
 await assert.rejects(getVideoJob(id,'someone-else',f.opts),e=>e.status===403);
 let result;for(let n=0;n<5;n++)result=await advanceVideoJob(id,'admin',f.opts);
 assert.equal(result.status,'completed');assert.equal(result.videoUrl,video);assert.equal(f.calls.artwork,2);assert.equal(f.calls.submit,1);assert.equal(f.calls.upload,1);
 await advanceVideoJob(id,'admin',f.opts);assert.equal(f.calls.submit,1);assert.equal(f.calls.artwork,2);
 assert.ok(!JSON.stringify(result).includes('fake-key'));assert.ok(!JSON.stringify(result).includes('sourceVideoUrl'));
});
test('parallel calls cannot generate the same paid image twice',async()=>{
 const f=fixture();await createVideoJob({id,style:'Blanco y dorado'},'admin',f.opts);
 await Promise.all([advanceVideoJob(id,'admin',f.opts),advanceVideoJob(id,'admin',f.opts)]);assert.equal(f.calls.artwork,1);
});
test('ambiguous billable request is not automatically submitted again',async()=>{
 const f=fixture();await createVideoJob({id,style:'Blanco y dorado'},'admin',f.opts);
 await advanceVideoJob(id,'admin',f.opts);await advanceVideoJob(id,'admin',f.opts);
 let count=0;const opts={...f.opts,fetcher:async()=>{count++;throw Error('network lost')}};
 const result=await advanceVideoJob(id,'admin',opts);assert.equal(result.status,'uncertain');
 await advanceVideoJob(id,'admin',opts);assert.equal(count,1);
});
test('expired lease is flagged uncertain rather than repeating a paid phase',async()=>{
 const f=fixture();await createVideoJob({id,style:'Blanco y oro'},'admin',f.opts);
 Object.assign(f.data.get('aiVideoOpeningJobs/'+id),{status:'running',leaseUntil:Timestamp.fromMillis(1)});
 const result=await advanceVideoJob(id,'admin',f.opts);assert.equal(result.status,'uncertain');assert.equal(f.calls.artwork,0);
});
test('failed Cloudinary storage resumes storage only and never regenerates video',async()=>{
 const f=fixture();await createVideoJob({id,style:'Verde y oro'},'admin',f.opts);for(let n=0;n<4;n++)await advanceVideoJob(id,'admin',f.opts);
 const failed=await advanceVideoJob(id,'admin',{...f.opts,upload:async()=>{throw Error('storage')}});assert.equal(failed.status,'queued');assert.equal(failed.step,'store');
 const done=await advanceVideoJob(id,'admin',f.opts);assert.equal(done.status,'completed');assert.equal(f.calls.submit,1);
});
test('queue and resource origins cannot redirect bearer keys or trigger arbitrary fetches',async()=>{
 for(const url of [`https://evil.com/fal-ai/kling-video/requests/${requestId}`,`https://queue.fal.run.evil.com/fal-ai/kling-video/requests/${requestId}`,`https://queue.fal.run/fal-ai/kling-video/requests/${requestId}/evil`,`https://queue.fal.run/fal-ai/kling-video/requests/${requestId}?token=x`])assert.throws(()=>falQueueUrl(url,requestId));
 let count=0;await assert.rejects(uploadOpeningVideo('http://127.0.0.1/secret',id,{fetcher:async()=>{count++}}));assert.equal(count,0);
});
test('classic invitations retain defaults, video cannot publish incomplete resources or external URLs',()=>{
 assert.equal(aiPublishSchema.parse(valid).videoOpening.mode,'classic');
 assert.throws(()=>aiPublishSchema.parse({...valid,videoOpening:{mode:'video'}}));
 const opening={mode:'video',closedUrl:image,sheetUrl:image,videoUrl:video};assert.ok(openingReady(opening));assert.equal(aiPublishSchema.parse({...valid,videoOpening:opening}).videoOpening.videoUrl,video);
 assert.throws(()=>videoOpeningSchema.parse({...opening,videoUrl:'https://evil.com/video.mp4'}));
 const doc='<html><head></head><body>Body</body></html>';assert.equal(videoBodyDocument(doc,false),doc);assert.ok(videoBodyDocument(doc,true).includes('data-video-replaced-hero'));
});
test('V2 checkpoints opening before design and reuses completed video on resume',async()=>{
 const draft={...valid,artwork:{},imageUrl:'',imagePrompt:'Verde y oro',videoOpening:{mode:'video'},publication:{slug:valid.slug,eventDate:'',features:valid.features}};
 let generated=0;const args={draft,options:{cover:false,envelopes:false,floral:false},videoOpening:async()=>{generated++;return {mode:'video',closedUrl:image,sheetUrl:image,videoUrl:video}},artwork:async()=>{throw Error('unexpected')},design:async()=>valid.cover,progress:()=>{},checkpoint:async()=>{}};
 const result=await runV2Pipeline(args);assert.equal(generated,1);assert.equal(result.videoOpening.videoUrl,video);
 await runV2Pipeline({...args,draft:result});assert.equal(generated,1);assert.equal(v2SavePayload(result).videoOpening.videoUrl,video);
});

test('video frames demand photorealistic materials while inheriting the V2 palette and respecting clear paper',()=>{
 for(const kind of ['video-closed','video-sheet']){
  const prompt=artworkPrompt(kind,'Verde olivo y bronce, sin flores',true);
  assert.ok(prompt.includes('ULTRA-PHOTOREALISTIC'));
  assert.ok(prompt.includes('cotton-paper grain'));
  assert.ok(prompt.includes('Verde olivo y bronce, sin flores'));
 }
 assert.ok(artworkPrompt('video-sheet','Elegante verde',true).includes('central 65% completely empty'));
});
