import test from 'node:test';import assert from 'node:assert/strict';
import {coverOutputSchema,coverInputSchema,coverDocument,parseCoverResponse} from '../lib/ai/cover-code.js';
const cover={summary:'Portada',html:'<section><h1>María y Luis</h1><img src="{{COVER_IMAGE}}" alt="Portada"></section>',css:'section{min-height:100svh;background:#f4eee5}',warnings:[]};
test('admite código original HTML CSS y responsive',()=>{assert.equal(coverOutputSchema.safeParse(cover).success,true)});
test('rechaza scripts, eventos, iframes, formularios y recursos ejecutables',()=>{for(const html of ['<script>alert(1)</script>','<img src=x onerror="alert(1)">','<iframe src="x"></iframe>','<form action="https://x"></form>','<meta http-equiv="refresh">','<a href="javascript:alert(1)">x</a>'])assert.equal(coverOutputSchema.safeParse({...cover,html}).success,false,html)});
test('rechaza CSS que cierre el documento o importe bibliotecas',()=>{for(const css of ['</style><script>alert(1)</script>','@import url(https://x.test/x.css);'])assert.equal(coverOutputSchema.safeParse({...cover,css}).success,false)});
test('acepta únicamente URLs de imagen de Cloudinary',()=>{const input={prompt:'Portada elegante',name1:'A',name2:'B',occasion:'Boda',dateLabel:'',imageUrl:'',previous:null};assert.equal(coverInputSchema.safeParse(input).success,true);for(const imageUrl of ['file:///etc/passwd','http://localhost/a','https://evil.test/a','javascript:alert(1)'])assert.equal(coverInputSchema.safeParse({...input,imageUrl}).success,false);assert.equal(coverInputSchema.safeParse({...input,imageUrl:'https://res.cloudinary.com/demo/image/upload/v1/a.webp'}).success,true)});
test('preview tiene CSP restrictiva y reemplaza marcador de imagen',()=>{const html=coverDocument(cover,'https://res.cloudinary.com/demo/image/upload/a.webp','https://example.test');assert.ok(html.includes("script-src 'none'"));assert.ok(html.includes("connect-src 'none'"));assert.ok(html.includes("form-action 'none'"));assert.ok(html.includes('/fonts/allura.ttf'));assert.ok(!html.includes('{{COVER_IMAGE}}'))});
test('rechaza respuestas incompletas o sin código válido',()=>{assert.throws(()=>parseCoverResponse({status:'incomplete'}));assert.deepEqual(parseCoverResponse({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(cover)}]}]}),cover)});

test('admite ventanas declarativas con SVG y conserva el runtime seguro',()=>{
 const popup={...cover,html:'<main><button type="button" data-popup-open="detalles"><svg viewBox="0 0 20 20"><path d="M1 1h10v10z"/></svg>Ver detalles</button><dialog data-popup id="detalles" aria-labelledby="titulo"><button type="button" data-popup-close>Cerrar</button><h2 id="titulo">Detalles</h2><svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="5"/></svg><p>Texto aportado</p></dialog></main>'};
 assert.equal(coverOutputSchema.safeParse(popup).success,true);
 const document=coverDocument(popup,'','https://example.test',{fullInvitation:true,published:true});
 assert.ok(document.includes('data-popup-open="detalles"'));assert.ok(document.includes('/ai/invitation-runtime.js'));assert.ok(document.includes('dialog[data-popup]:not([open])'));
 assert.ok(document.includes("connect-src 'none'"));
 assert.equal(coverOutputSchema.safeParse({...popup,html:popup.html.replace('data-popup-close','onclick="alert(1)"')}).success,false);
});
