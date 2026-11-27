import test from 'node:test';import assert from 'node:assert/strict';
import {preserveWhatsappConfirmation as preserve,whatsappRemovalRequested} from '../lib/ai/whatsapp-confirmation.js';
const a='<a href="https://wa.me/528338492533?text=Hola">Confirmar con Nancy</a>';
const previous={html:`<main><section>${a}</section></main>`};
test('unrelated edits preserve the real WhatsApp link and prefilled message',()=>{
 const proposal={html:'<main><h1>Nueva portada</h1></main>',css:'new styles'};
 const result=preserve(proposal,previous,'Cambia la foto de portada');
 assert.ok(result.html.includes(a));assert.ok(result.html.includes('Nueva portada'));assert.equal(result.css,proposal.css);assert.ok(result.html.indexOf(a)<result.html.indexOf('</main>'));
 assert.equal(preserve(result,previous,'Cambia los colores').html,result.html);
});
test('explicit removal or replacement is respected and preservation requests are honored',()=>{
 const proposal={html:'<main>Sin confirmación</main>'};
 for(const prompt of ['Quita la confirmación por WhatsApp','Cambia el número de teléfono','Solo confirmar por RSVP'])assert.equal(preserve(proposal,previous,prompt),proposal);
 assert.ok(preserve(proposal,previous,'No quites la confirmación por WhatsApp').html.includes(a));
 assert.equal(preserve(proposal,null,'Cambia colores'),proposal);
});
test('multiple contacts are preserved without duplicating existing links',()=>{
 const b='<a href="https://wa.me/521234567890">Novio</a>';
 const result=preserve({html:`<main>${a}</main>`},{html:a+b},'Cambia el itinerario');
 assert.equal(result.html.split(a).length-1,1);assert.ok(result.html.includes(b));
});

test('natural removal wording and screenshot-style references do not restore WhatsApp',()=>{
 const proposal={html:'<main><h1>Invitación</h1></main>'};
 for(const prompt of ['Ya no quiero la confirmación de asistencia','No quiero que salga confirmar por WhatsApp','Puedes borrar esa sección de confirmar asistencia','Elimina esto','Borra esa sección','Quítame el botón de WhatsApp'])assert.equal(preserve(proposal,previous,prompt),proposal,prompt);
 for(const prompt of ['No borres la confirmación por WhatsApp','No elimines la confirmación','Conserva la confirmación por WhatsApp','Quita esa foto de la portada'])assert.ok(preserve(proposal,previous,prompt).html.includes(a),prompt);
});
test('explicit removal cleans only auto-preserved blocks even if AI returned them again',()=>{
 const auto=preserve({html:'<main><section>Vestimenta</section></main>'},previous,'Cambia los colores');
 assert.ok(auto.html.includes('data-preserved-whatsapp'));
 const removed=preserve(auto,auto,'Borra esa sección de confirmar asistencia');
 assert.ok(!removed.html.includes('data-preserved-whatsapp'));assert.ok(!removed.html.includes('wa.me'));assert.ok(removed.html.includes('Vestimenta'));
 assert.equal(whatsappRemovalRequested('Cambia el número de WhatsApp'),false);
});
