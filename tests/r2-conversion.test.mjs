import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import path from 'node:path';import {execFileSync} from 'node:child_process';import ffmpeg from 'ffmpeg-static';
import {conversionTicket,readConversionTicket} from '../lib/media/conversion-ticket.js';
import {transcodeFile,transcodeArgs} from '../lib/media/convert-upload.js';
const secret='fixture-secret-'.repeat(4),actorUid='test-owner',value={key:'uploads/audio/12345678-abcd-4321-abcd-123456789abc.mpeg',kind:'audio',size:1200,owner:actorUid,expiresAt:Date.now()+600000};
test('conversion tickets are scoped to owner, expiry and a generated R2 upload key',()=>{
 const ticket=conversionTicket(value,secret);assert.deepEqual(readConversionTicket(ticket,secret,{actorUid}),value);
 for(const changed of [{owner:'other'},{expiresAt:Date.now()-1},{key:'../../file.mpeg'},{kind:'images'}])assert.throws(()=>readConversionTicket(conversionTicket({...value,...changed},secret),secret,{actorUid}));
 assert.throws(()=>readConversionTicket(ticket+'x',secret,{actorUid}));
});
test('MPEG converts to playable MP3/MP4 using only local files and preserves input',async()=>{
 const folder=await mkdtemp(path.join(tmpdir(),'momently-codec-test-'));
 try{
 const audio=path.join(folder,'audio.mpeg'),mp3=path.join(folder,'audio.mp3'),video=path.join(folder,'video.mpg'),mp4=path.join(folder,'video.mp4');
 execFileSync(ffmpeg,['-v','error','-f','lavfi','-i','anullsrc=r=44100:cl=stereo','-t','0.3','-c:a','libmp3lame','-f','mp3',audio]);
 const original=await readFile(audio);await transcodeFile(audio,mp3,'audio');assert.ok((await readFile(mp3)).length>100);assert.deepEqual(await readFile(audio),original);
 execFileSync(ffmpeg,['-v','error','-f','lavfi','-i','color=c=blue:s=160x90:r=15','-t','0.3','-c:v','mpeg2video','-f','mpeg',video]);
 await transcodeFile(video,mp4,'video');assert.equal((await readFile(mp4)).toString('ascii',4,8),'ftyp');
 const bad=path.join(folder,'playlist.mpeg');await writeFile(bad,'#EXTM3U\nhttp://127.0.0.1:1/private\n');await assert.rejects(transcodeFile(bad,mp3,'audio'),e=>e.status===400);
 assert.ok(!transcodeArgs(audio,mp3,'audio').includes('-t'));assert.ok(transcodeArgs(audio,mp3,'audio').includes('file,pipe'));
 }finally{await rm(folder,{recursive:true,force:true});}
});
