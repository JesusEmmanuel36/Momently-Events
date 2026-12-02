// This font is optional: festival themes alone never opt in.
export function coachellaFontRequested(prompt){
 const text=String(prompt||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 return text.split(/[.!?;\n]+/).some(clause=>{
  if(/\b(?:no|sin|nunca)\b.{0,55}\b(?:coachella|coachellea|chellatype)\b/.test(clause)||/\b(?:quita|elimina|evita)\b.{0,55}\b(?:coachella|coachellea|chellatype)\b/.test(clause))return false;
  return /\b(?:font|fuente|tipografia|tipo|letra|letras|usa|usar|utiliza|aplica|pon)\b.{0,35}\b(?:coachella|coachellea|chellatype)\b/.test(clause)||/\b(?:coachella|coachellea|chellatype)\s+(?:como\s+)?(?:font|fuente|tipografia)\b/.test(clause);
 });
}
const family= /\b(?:ChellaType|Coachella|Coachellea)\b/gi;
const declarations= /((?:\bfont(?:-family)?|--[\w-]*font[\w-]*)\s*:\s*)([^;}"<>]*(?:"[^"<>]*"[^;}<>]*)?)/gi;
export function customFontCss(origin){return `@font-face{font-family:ChellaType;src:url('${String(origin).replace(/\/$/,'')}/fonts/chellatype.ttf') format('truetype');font-display:swap}`}
export function usesCoachella(cover){return [...(String(cover?.css||'')+' '+String(cover?.html||'')).matchAll(declarations)].some(match=>/\b(?:ChellaType|Coachella|Coachellea)\b/i.test(match[2]))||cover?.envelopeIntro?.titleFont==='coachella'||cover?.envelopeIntro?.subtitleFont==='coachella'||cover?.envelopeLetter?.titleFont==='coachella'||cover?.envelopeLetter?.bodyFont==='coachella'||Object.values(cover?.featureAppearance||{}).some(style=>style?.headingFont==='coachella'||style?.bodyFont==='coachella')||Boolean(cover?.envelopeLetter?.content?.lines?.some(line=>line.font==='coachella'))}
export function enforceCustomFontOptIn(proposal,previous,prompt){
 if(coachellaFontRequested(prompt)||usesCoachella(previous))return proposal;
 const clean=value=>String(value).replace(declarations,(all,prefix,fonts)=>prefix+fonts.replace(family,'Cormorant'));
 const next={...proposal,css:clean(proposal.css),html:clean(proposal.html)};
 if(next.envelopeIntro)next.envelopeIntro={...next.envelopeIntro,titleFont:next.envelopeIntro.titleFont==='coachella'?null:next.envelopeIntro.titleFont,subtitleFont:next.envelopeIntro.subtitleFont==='coachella'?null:next.envelopeIntro.subtitleFont};
 if(next.envelopeLetter){const letter={...next.envelopeLetter};if(letter.titleFont==='coachella')letter.titleFont='serif';if(letter.bodyFont==='coachella')letter.bodyFont='sans';if(letter.content)letter.content={...letter.content,lines:letter.content.lines.map(line=>({...line,font:line.font==='coachella'?'serif':line.font}))};next.envelopeLetter=letter;}
 if(next.featureAppearance)next.featureAppearance=Object.fromEntries(Object.entries(next.featureAppearance).map(([key,style])=>[key,{...style,headingFont:style.headingFont==='coachella'?'serif':style.headingFont,bodyFont:style.bodyFont==='coachella'?'sans':style.bodyFont}]));
 return next;
}
