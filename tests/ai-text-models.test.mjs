import test from 'node:test';
import assert from 'node:assert/strict';
import {TEXT_MODEL_OPTIONS,resolveTextModel,normalizeTextModel} from '../lib/ai/text-models.js';
import {textUsageCost} from '../lib/ai/usage-cost.js';
import {coverInputSchema} from '../lib/ai/cover-code.js';
import {generateInvitationDesign} from '../lib/ai/design-provider.js';
import {aiPublishSchema,buildAiEvent} from '../lib/ai/publishing.js';
import {v2SavePayload} from '../lib/ai/v2-pipeline.js';
const input={imageUrl:'',prompt:'Una boda elegante sin datos pendientes',name1:'Ana',name2:'Luis',occasion:'Boda',dateLabel:''};
const cover={summary:'Boda',html:'<main><h1>Ana y Luis</h1></main>',css:'main{color:#222}',warnings:[]};
test('model selection allows only the advertised models and preserves legacy server defaults',()=>{
 assert.equal(normalizeTextModel('invalid'),'gpt-6.1-sol');
 assert.equal(resolveTextModel(undefined,{OPENAI_TEXT_MODEL:'legacy-model'}),'legacy-model');
 assert.equal(resolveTextModel('gpt-6-luna',{OPENAI_TEXT_MODEL:'gpt-6.1-sol'}),'gpt-6-luna');
 assert.throws(()=>resolveTextModel('unapproved-model',{}));
 assert.equal(coverInputSchema.safeParse({...input,textModel:'unapproved-model'}).success,false);
 assert.equal(coverInputSchema.safeParse(input).success,true);
});
test('selected models actually reach OpenAI and return model-specific usage estimates',async()=>{
 for(const model of TEXT_MODEL_OPTIONS){
  let sent;
  const result=await generateInvitationDesign({...input,textModel:model.id},{env:{OPENAI_API_KEY:'test',OPENAI_TEXT_MODEL:'gpt-6.1-sol'},fetcher:async(url,options)=>{
   sent=JSON.parse(options.body);return Response.json({status:'completed',usage:{input_tokens:10000,output_tokens:6000},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(cover)}]}]});
  }});
  assert.equal(sent.model,model.id);assert.equal(result.model,model.id);assert.ok(result.cost.usd>0);
 }
});
test('savings match uncached reference token costs; cached inputs use each model rate',()=>{
 const usage={input_tokens:10000,output_tokens:6000};
 assert.equal(textUsageCost('gpt-6.1-sol',usage).usd,.08);
 assert.equal(textUsageCost('gpt-6.1-terra',usage).usd,.04);
 assert.equal(textUsageCost('gpt-6-luna',usage).usd,.004);
 assert.equal(textUsageCost('gpt-6-luna',{input_tokens:10000,input_tokens_details:{cached_tokens:2000},output_tokens:6000}).usd,.00382);
});
test('saved selection stays in private editor metadata and survives V2 save payload',()=>{
 const draft={...input,textModel:'gpt-6.1-terra',cover,envelopeLayout:{openWidth:101,openBottom:4},publication:{slug:'ana-y-luis',eventDate:'',features:{rsvp:true,passes:false,photos:false}}};
 const payload=v2SavePayload(draft);assert.equal(payload.textModel,'gpt-6.1-terra');
 const event=buildAiEvent(aiPublishSchema.parse(payload),'admin');
 assert.equal(event.aiEditor.textModel,'gpt-6.1-terra');assert.equal('textModel' in event.publicData.aiDesign,false);
 assert.equal(aiPublishSchema.safeParse({...payload,textModel:'arbitrary-model'}).success,false);
});
