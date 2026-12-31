// Exercise the explicit legacy compatibility mode with mocked resources.
process.env.CLOUDINARY_DISABLED='false';
import test from 'node:test';import assert from 'node:assert/strict';
import {screenshotRequestAllowed,screenshotInputSchema,screenshotDocument,SCREENSHOT_ORIGIN,SCREENSHOT_WIDTH,captureInvitation} from '../lib/ai/invitation-screenshot.js';
const cover={summary:'test',html:'<main><section><h1>Invitación</h1></section><section data-reveal>Última sección</section></main>',css:'section{min-height:844px;color:#123}',warnings:[]};
test('screenshot accepts unsaved designs and uses all sections and native feature previews',()=>{
 const input=screenshotInputSchema.parse({cover,features:{rsvp:true,passes:false,photos:false}}),doc=screenshotDocument(input);
 assert.equal(SCREENSHOT_WIDTH,390);assert.ok(doc.includes('Última sección'));assert.ok(doc.includes('momently-feature-preview'));assert.ok(doc.includes(SCREENSHOT_ORIGIN+'/fonts/allura.ttf'));
 assert.equal(screenshotInputSchema.safeParse({cover:{...cover,html:'<script>fetch("x")</script>'}}).success,false);
});
test('network policy blocks APIs, arbitrary navigation, scripts, redirects to local hosts and mutations',()=>{
 assert.equal(screenshotRequestAllowed('https://res.cloudinary.com/demo/image/upload/v1/a.jpg','image'),true);
 assert.equal(screenshotRequestAllowed(SCREENSHOT_ORIGIN+'/ai/invitation-runtime.js','script'),true);
 for(const [url,type,method]of [
  ['http://127.0.0.1/admin','image','GET'],['http://169.254.169.254/latest/meta-data','image','GET'],
  [SCREENSHOT_ORIGIN+'/api/public/rsvp','fetch','GET'],[SCREENSHOT_ORIGIN+'/admin','document','GET'],
  ['https://res.cloudinary.com/demo/image/fetch/http://localhost','image','GET'],
  ['https://res.cloudinary.com/demo/image/upload/a.jpg','script','GET'],
  ['https://res.cloudinary.com/demo/image/upload/a.jpg','image','POST'],
  ['https://res.cloudinary.com.evil.test/demo/image/upload/a.jpg','image','GET'],
 ])assert.equal(screenshotRequestAllowed(url,type,method),false,url);
});
test('video opening screenshot shows static final sheet and escapes text without rendering a video intro',()=>{
 const doc=screenshotDocument(screenshotInputSchema.parse({cover,videoOpening:{mode:'video',closedUrl:'https://res.cloudinary.com/demo/image/upload/closed.webp',sheetUrl:'https://res.cloudinary.com/demo/image/upload/sheet.webp',videoUrl:'https://res.cloudinary.com/demo/video/upload/open.mp4'},title:'Ana <script>bad</script>',date:'12 de diciembre'}));
 assert.ok(doc.includes('data-capture-sheet'));assert.ok(doc.includes('Ana &lt;script&gt;bad&lt;/script&gt;'));assert.ok(!doc.includes('<video'));assert.ok(doc.includes('sheet.webp'));
});
test('invalid screenshot payload fails before launching a browser',async()=>{
 let launches=0;await assert.rejects(captureInvitation({cover:{html:'bad'}},{launch:async()=>{launches++}}),e=>e.status===400);assert.equal(launches,0);
});
