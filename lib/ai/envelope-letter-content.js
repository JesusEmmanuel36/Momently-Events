import {z} from 'zod';
import {stationeryFontNames,stationeryFonts} from './envelope-intro.js';
const roles=['initials','title','subtitle','date','body'];
export const envelopeLetterContentSchema=z.object({mode:z.enum(['default','custom']),lines:z.array(z.object({text:z.string().max(240),role:z.enum(roles),font:z.enum(stationeryFontNames),scale:z.number().min(.5).max(2),color:z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable()}).strict()).max(6)}).strict();
export const envelopeLetterContentJsonSchema={anyOf:[{type:'null'},{type:'object',additionalProperties:false,required:['mode','lines'],properties:{mode:{type:'string',enum:['default','custom']},lines:{type:'array',maxItems:6,items:{type:'object',additionalProperties:false,required:['text','role','font','scale','color'],properties:{text:{type:'string',maxLength:240},role:{type:'string',enum:roles},font:{type:'string',enum:stationeryFontNames},scale:{type:'number',minimum:.5,maximum:2},color:{type:['string','null'],pattern:'^#[0-9a-fA-F]{6}$'}}}}}}]};
export function letterContentChangeRequested(prompt){return String(prompt||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().split(/[.!?;\n]+/).some(clause=>{
 if(/\b(no|nunca|sin)\b.{0,65}\b(cambi|modifi|alter|toqu|toc|redisen|ajust)/.test(clause)||/\b(conserva|manten|respeta|deja igual)\b/.test(clause))return false;
 const target=/\b(hoja|carta|tarjeta|papel)\b.{0,75}\b(sobre|sale|salga|interior)\b/.test(clause)||/\bsobre\b.{0,50}\b(hoja|carta|tarjeta|papel)\b/.test(clause);
 return target&&/\b(contenido|texto|iniciales|monograma|nombre|nombres|fecha|frase|escrib|que diga|quita|elimina|restaura|original|personaliz|custom|vac[ií]a)\w*/.test(clause);
})}
export function letterLines(value,{title='',subtitle='',date=''}={}){
 const p=envelopeLetterContentSchema.safeParse(value);if(!p.success||p.data.mode!=='custom')return null;
 const replacements={NAMES:title,OCCASION:subtitle,DATE:date,INITIALS:title.split(/\s+(?:y|&)\s+/i).map(name=>(Array.from(name.trim())[0]||'').toUpperCase()).filter(Boolean).join(' & ')};
 return p.data.lines.map(line=>({...line,text:line.text.replace(/\{\{(NAMES|OCCASION|DATE|INITIALS)\}\}/g,(_,key)=>replacements[key])}));
}
export function letterLineStyle(line){const size={initials:'clamp(1.4rem,7cqw,3rem)',title:'clamp(.8rem,3.5cqw,1.5rem)',subtitle:'clamp(.55rem,2cqw,.9rem)',date:'clamp(.55rem,2cqw,.9rem)',body:'clamp(.55rem,2cqw,.9rem)'};return {fontFamily:stationeryFonts[line.font],fontSize:`calc(${size[line.role]} * ${line.scale})`,color:line.color||'var(--letter-text,#4B3E31)',lineHeight:1.2,whiteSpace:'pre-wrap',margin:0,maxWidth:'100%',overflowWrap:'anywhere'}}
