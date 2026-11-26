import test from 'node:test';import assert from 'node:assert/strict';
import {defaultEnvelopeIntro,envelopeIntroSchema,resolveEnvelopeIntro,envelopeIntroView,envelopeIntroChangeRequested} from '../lib/ai/envelope-intro.js';
import {defaultEnvelopeLetter,resolveEnvelopeLetter} from '../lib/ai/envelope-letter.js';
import {letterLines,envelopeLetterContentSchema,letterContentChangeRequested} from '../lib/ai/envelope-letter-content.js';
import {coverOutputSchema} from '../lib/ai/cover-code.js';
const custom={mode:'custom',lines:[{text:'{{INITIALS}}',role:'initials',font:'serif',scale:1.5,color:null},{text:'{{NAMES}}',role:'title',font:'serif',scale:1,color:null},{text:'{{DATE}}',role:'date',font:'sans',scale:1,color:null}]};
test('legacy header is identical and generic design changes cannot override it',()=>{
 assert.equal(envelopeIntroView(undefined,'XV años').titleText,'Una invitación para ti');assert.equal(envelopeIntroView(undefined,'XV años').subtitleText,'XV años');
 const changed={...defaultEnvelopeIntro,titleText:'Tenemos algo que celebrar',titleFont:'script',titleScale:1.2};
 assert.equal(resolveEnvelopeIntro(changed,undefined,'Rediseña toda la invitación en rosa'),undefined);
 assert.deepEqual(resolveEnvelopeIntro(defaultEnvelopeIntro,changed,'Cambia la portada'),changed);
 assert.deepEqual(resolveEnvelopeIntro(changed,undefined,'Cambia «Una invitación para ti» a cursiva'),changed);
 assert.equal(envelopeIntroChangeRequested('No cambies el encabezado del sobre'),false);
});
test('custom sheet replaces base copy, uses live names and supports blank or restored original',()=>{
 const proposed={...defaultEnvelopeLetter,background:'#123456',content:custom};
 assert.equal(resolveEnvelopeLetter(proposed,undefined,'Cambia la galería'),undefined);
 const resolved=resolveEnvelopeLetter(proposed,undefined,'En la hoja del sobre pon iniciales, nombres y fecha');
 assert.equal(resolved.content.mode,'custom');assert.equal(resolved.background,defaultEnvelopeLetter.background);assert.equal(letterLines(resolved.content,{title:'Karina y Daniel',date:'23 de enero de 2027'})[0].text,'K & D');
 assert.equal(letterLines(resolved.content,{title:'Ana y Luis'})[1].text,'Ana y Luis');
 const preserved=resolveEnvelopeLetter({...proposed,background:'#111111',content:null},proposed,'Cambia el fondo de la hoja del sobre');assert.deepEqual(preserved.content,custom);
 assert.deepEqual(letterLines({mode:'custom',lines:[]}),[]);assert.equal(letterLines({mode:'default',lines:[]}),null);
 const restored=resolveEnvelopeLetter({...proposed,content:{mode:'default',lines:[]}},proposed,'Restaura el contenido original de la hoja del sobre');assert.equal(restored.content.mode,'default');
 assert.equal(letterContentChangeRequested('No cambies el contenido de la hoja del sobre'),false);
});
test('font/size/color controls are bounded data, no arbitrary CSS and old documents stay valid',()=>{
 assert.equal(envelopeIntroSchema.safeParse({...defaultEnvelopeIntro,titleFont:'url(evil)'}).success,false);
 assert.equal(envelopeIntroSchema.safeParse({...defaultEnvelopeIntro,titleScale:99}).success,false);
 assert.equal(envelopeLetterContentSchema.safeParse({...custom,lines:[{...custom.lines[0],color:'red;position:fixed'}]}).success,false);
 const cover={summary:'Test',html:'<main>Invitación</main>',css:'main{color:#123}',warnings:[]};assert.equal(coverOutputSchema.parse(cover).envelopeIntro,undefined);
 const saved=coverOutputSchema.parse(JSON.parse(JSON.stringify({...cover,envelopeIntro:defaultEnvelopeIntro,envelopeLetter:{...defaultEnvelopeLetter,content:custom}})));assert.deepEqual(saved.envelopeLetter.content,custom);
});

test('font changes of an existing custom sheet can update its lines without resetting other styling',()=>{
 const previous={...defaultEnvelopeLetter,background:'#123456',content:custom};
 const proposal={...defaultEnvelopeLetter,content:{...custom,lines:custom.lines.map(line=>({...line,font:'script'}))}};
 const next=resolveEnvelopeLetter(proposal,previous,'Cambia la tipografía de la hoja del sobre a cursiva');
 assert.equal(next.background,previous.background);assert.equal(next.content.lines[0].font,'script');
});
