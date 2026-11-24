import test from 'node:test';import assert from 'node:assert/strict';
import {generateInvitationDesign} from '../lib/ai/design-provider.js';
const input={imageUrl:'',prompt:'Boda de Ana y Luis sin datos pendientes',name1:'Ana',name2:'Luis',occasion:'Nuestra boda',dateLabel:'23 de enero de 2027'};
const cover={summary:'Invitación',html:'<main><h1>Ana y Luis</h1></main>',css:'main{color:#123}',warnings:[]};
function options(output,status='completed',extra={}){const logs=[];return {logs,env:{OPENAI_API_KEY:'secret-for-test'},logger:{error:(...args)=>logs.push(args)},fetcher:async()=>Response.json({id:'resp-test',status,output:[{type:'message',content:[{type:'output_text',text:typeof output==='string'?output:JSON.stringify(output)}]}],...extra})}}
test('design failures distinguish incomplete output, invalid JSON, safety and schema without logging content',async()=>{
 for(const [output,status,extra,code]of [
  [cover,'incomplete',{incomplete_details:{reason:'max_output_tokens'}},'incomplete'],
  ['invalid','completed',{},'invalid_json'],
  [{...cover,html:'<main><script>secret-personal-data</script></main>'},'completed',{},'schema_validation'],
  [{...cover,summary:'a'.repeat(1201)},'completed',{},'schema_validation'],
 ]){
  const opts=options(output,status,extra);
  await assert.rejects(generateInvitationDesign(input,opts),error=>error.code==='ai_design_'+code);
  assert.equal(opts.logs[0][1].responseId,'resp-test');
  assert.ok(!JSON.stringify(opts.logs).includes('secret-personal-data'));
  assert.ok(!JSON.stringify(opts.logs).includes('secret-for-test'));
 }
});
test('a valid design still passes with no extra provider requests',async()=>{
 const opts=options(cover);let calls=0;const fetcher=opts.fetcher;opts.fetcher=(...args)=>{calls++;return fetcher(...args)};
 const result=await generateInvitationDesign(input,opts);assert.ok(result.cover.html.includes('Ana'));assert.equal(calls,1);assert.equal(opts.logs.length,0);
});

test('care for children is not mistaken for missing event information',async()=>{
 const opts=options({...cover,html:'<main><p>Te pedimos estar pendiente de los niños y acompañarlos.</p></main>'});
 const result=await generateInvitationDesign({...input,prompt:'Boda, niños bienvenidos con supervisión.'},opts);
 assert.ok(result.cover.html.includes('pendiente de los niños'));
 const missing=options({...cover,html:'<main><p>Horario pendiente de confirmar.</p></main>'});
 await assert.rejects(generateInvitationDesign({...input,prompt:'Boda, omite datos faltantes.'},missing),error=>error.code==='ai_design_unrequested_pending_text');
});
