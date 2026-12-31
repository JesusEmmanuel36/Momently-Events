import {r2OriginalUrl} from '../media/r2-delivery.js';
import {resolveTextModel} from './text-models.js';
import {enforceCustomFontOptIn} from './custom-fonts.js';
import {resolveEnvelopeIntro} from './envelope-intro.js';
import {getAdminDb} from '../firebase/admin.js';
import {visualReference} from './v2-plan.js';
import {preserveWhatsappConfirmation} from './whatsapp-confirmation.js';
import {resolveRsvpTitle} from './rsvp-title.js';
import {resolveEnvelopeLetter} from './envelope-letter.js';
import {textUsageCost} from './usage-cost.js';
import {resolveMusicControl} from './music-control.js';
import {pendingTextAllowed,hasPendingEventText} from './invitation-instructions.js';
import {AppError} from '../errors.js';
import {COVER_INSTRUCTIONS,coverInputSchema,coverOutputJsonSchema,coverOutputSchema,parseCoverResponse} from './cover-code.js';
export async function generateInvitationDesign(input,{env=process.env,fetcher=fetch,db,logger=console}={}){
 if(!env.OPENAI_API_KEY)throw new AppError('Falta OPENAI_API_KEY en este servidor.',503);
 const data=coverInputSchema.parse(input);
const model=resolveTextModel(data.textModel,env);let styleReference; if(data.referenceEventId&&!data.previous){const ref=await (db||getAdminDb()).collection('events').doc(data.referenceEventId).get();if(ref.exists&&ref.data().templateKey==='ai-designed')styleReference=visualReference(ref.data().publicData?.aiDesign?.cover)}const content=[{type:'input_text',text:JSON.stringify({...data,...(styleReference?{styleReference}: {})})}];if(data.imageUrl)content.push({type:'input_image',image_url:r2OriginalUrl(data.imageUrl),detail:'high'});for(const image of data.referenceImageUrls||[])if(image!==data.imageUrl)content.push({type:'input_image',image_url:r2OriginalUrl(image),detail:'high'});
 let response;try{response=await fetcher('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:`Bearer ${env.OPENAI_API_KEY}`,'Content-Type':'application/json'},signal:AbortSignal.timeout(240000),body:JSON.stringify({model,store:false,reasoning:{effort:'medium'},max_output_tokens:24000,instructions:COVER_INSTRUCTIONS+' Si se recibe styleReference, úsala únicamente como referencia visual y estructural. No copies datos, fotos, teléfonos ni enlaces del evento de referencia. El encargo actual tiene prioridad.',input:[{role:'user',content}],text:{format:{type:'json_schema',name:'cover_code',strict:true,schema:coverOutputJsonSchema}}})})}catch{throw new AppError('La generación tardó demasiado. Intenta otra vez.',504)}
 if(!response.ok)throw new AppError(response.status===429?'Revisa el saldo o los límites de OpenAI.':'OpenAI no pudo generar la invitación. Revisa la clave y el modelo.',502);const result=await response.json();let cover;try{cover=parseCoverResponse(result);cover={...cover,envelopeIntro:resolveEnvelopeIntro(cover.envelopeIntro,data.previous?.envelopeIntro,data.prompt),rsvpTitle:resolveRsvpTitle(cover.rsvpTitle,data.managedFeatures?.rsvpTitle??data.previous?.rsvpTitle,data.prompt),envelopeLetter:resolveEnvelopeLetter(cover.envelopeLetter,data.previous?.envelopeLetter,data.prompt),musicControl:resolveMusicControl(cover.musicControl,data.previous?.musicControl,data.prompt)};cover=coverOutputSchema.parse(enforceCustomFontOptIn(preserveWhatsappConfirmation(cover,data.previous,data.prompt),data.previous,data.prompt));if(!pendingTextAllowed(data.prompt)&&hasPendingEventText(cover.html))throw Error('pending')}catch(error){
 const issues=(error.issues||[]).slice(0,12).map(issue=>({path:(issue.path||[]).join('.'),code:issue.code,...(['HTML no permitido','CSS no permitido','Enlace no permitido'].includes(issue.message)?{rule:issue.message}:{})}));
 const reason=result.status!=='completed'?'incomplete':error instanceof SyntaxError?'invalid_json':error.message==='pending'?'unrequested_pending_text':issues.length?'schema_validation':'postprocessing';
 logger.error('AI invitation design validation failed',{responseId:result.id||null,status:result.status,reason,incompleteReason:result.incomplete_details?.reason||null,issues});
 let message='La respuesta de la IA no pasó la validación del diseño. Tus datos no necesariamente están mal.';
 if(reason==='incomplete')message='La IA devolvió el diseño incompleto'+(result.incomplete_details?.reason==='max_output_tokens'?' porque alcanzó el límite de salida.':'.')+' Los recursos listos se conservan.';
 else if(reason==='unrequested_pending_text')message='La IA añadió textos como «por confirmar» o «pendiente» que no solicitaste. El diseño fue rechazado; tus datos no necesariamente están mal.';
 else if(issues.some(issue=>issue.rule))message='La IA generó HTML, CSS o enlaces no permitidos. El diseño se rechazó por seguridad; no necesitas cambiar los datos del evento.';
 else if(reason==='invalid_json')message='La IA devolvió una respuesta de diseño que no pudo interpretarse. Los recursos listos se conservan.';
 else if(issues.length){const fields=[...new Set(issues.map(issue=>issue.path||'diseño'))].join(', ');message='La respuesta de la IA no pasó la validación en: '+fields+'. Los recursos listos se conservan.';}
 throw new AppError(message,502,'ai_design_'+reason);
 }return {cover,model,cost:textUsageCost(model,result.usage,env.AI_USD_TO_MXN),usage:{inputTokens:result.usage?.input_tokens||0,outputTokens:result.usage?.output_tokens||0}};
}
