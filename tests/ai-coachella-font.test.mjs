import test from 'node:test';import assert from 'node:assert/strict';import{readFile}from'node:fs/promises';
import {coachellaFontRequested,enforceCustomFontOptIn,usesCoachella} from '../lib/ai/custom-fonts.js';
import {coverDocument} from '../lib/ai/cover-code.js';
import {screenshotRequestAllowed} from '../lib/ai/invitation-screenshot.js';
const cover={summary:'Invitación',html:'<main><h1>Festival Coachella</h1></main>',css:'h1{font-family:Cormorant,serif}',warnings:[]};
const custom={...cover,css:'h1{font-family:"ChellaType",Georgia,serif}'};
test('explicit font aliases opt in; festival themes and negative requests do not',()=>{
 for(const prompt of ['font coachellea','tipo Coachella','Usa ChellaType en los nombres','Fuente Coachella para el título'])assert.equal(coachellaFontRequested(prompt),true,prompt);
 for(const prompt of ['Temática Coachella','Una invitación boho de festival','No uses fuente Coachella','Sin tipografía Coachella','Evita la fuente ChellaType'])assert.equal(coachellaFontRequested(prompt),false,prompt);
});
test('AI cannot add this family by default, while requested and existing uses survive',()=>{
 const clean=enforceCustomFontOptIn(custom,cover,'Haz una temática Coachella');assert.ok(!clean.css.includes('ChellaType'));
 assert.equal(usesCoachella(cover),false);assert.equal(usesCoachella(custom),true);
 assert.deepEqual(enforceCustomFontOptIn(custom,cover,'font coachellea'),custom);
 assert.deepEqual(enforceCustomFontOptIn(custom,custom,'Cambia la hora de recepción'),custom);
 const inline=enforceCustomFontOptIn({...cover,html:'<main><h1 style="font-family:ChellaType,serif">Ana</h1></main>'},null,'Boda clásica');assert.ok(!inline.html.includes('ChellaType'));
});
test('normal documents do not load optional font; requested documents and captures use local asset',async()=>{
 const normal=coverDocument(cover,'','https://example.com');assert.ok(!normal.includes('/fonts/chellatype.ttf'));
 const document=coverDocument(custom,'','https://example.com');assert.ok(document.includes('/fonts/chellatype.ttf'));assert.ok(document.includes('font-family:ChellaType;src:'));
 assert.equal(screenshotRequestAllowed('https://momentlyevents.vercel.app/fonts/chellatype.ttf','font'),true);
 const bytes=await readFile(new URL('../public/fonts/chellatype.ttf',import.meta.url));assert.equal(bytes.readUInt32BE(0),0x00010000);assert.ok(bytes.length>10000);
});

test('QR, RSVP and passes accept Coachella only on request and preserve saved styles',async()=>{
 const {featureAppearanceSchema,featureAppearanceJsonSchema,featureVariables,defaultFeatureStyle}=await import('../lib/ai/feature-appearance.js');
 const appearance=Object.fromEntries(['photos','rsvp','passes'].map(key=>[key,{...defaultFeatureStyle,headingFont:'coachella',bodyFont:'coachella'}]));
 assert.equal(featureAppearanceSchema.safeParse(appearance).success,true);
 assert.ok(featureAppearanceJsonSchema.properties.photos.properties.headingFont.enum.includes('coachella'));
 for(const key of Object.keys(appearance))assert.match(featureVariables(appearance,key)['--af-heading-font'],/ChellaType/);
 const proposal={...cover,featureAppearance:appearance};
 assert.equal(usesCoachella(proposal),true);
 const clean=enforceCustomFontOptIn(proposal,cover,'Cambia la fecha');
 assert.equal(clean.featureAppearance.photos.headingFont,'serif');assert.equal(clean.featureAppearance.photos.bodyFont,'sans');
 assert.equal(enforceCustomFontOptIn(proposal,cover,'Usa fuente Coachella en el QR'),proposal);
 assert.equal(enforceCustomFontOptIn(proposal,proposal,'Cambia la fecha'),proposal);
 assert.ok(coverDocument(proposal,'','https://example.com').includes('/fonts/chellatype.ttf'));
 assert.equal(defaultFeatureStyle.headingFont,'serif');
});
