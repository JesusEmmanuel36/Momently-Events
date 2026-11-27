// Preserve existing WhatsApp contacts when an unrelated edit drops generated HTML.
const links=html=>[...String(html||'').matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(https:\/\/(?:wa\.me\/|api\.whatsapp\.com\/send\b)[^"']*)\1[^>]*>[\s\S]*?<\/a\s*>/gi)].map(match=>({html:match[0],url:match[2]}));
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function clauses(prompt){return normalize(prompt).split(/[\n;]+|[.!?]+(?=\s|$)/)}
const protectedClause=clause=>/\b(no\s+(?:me\s+)?(?:cambies|modifiques|quites|borres|elimines|retires|suprimas)|conserva|manten|respeta)\b/.test(clause);
const target=clause=>/\b(whatsapp|whats|wa\.me|confirmacion|confirmar|asistencia|contacto|telefono|numero)\b/.test(clause);
const removal=clause=>/\b(?:quit(?:a|ar|as|es|en|ale|ame|alo|ala)|elimin\w*|borr\w*|retir\w*|suprim\w*|desactiv\w*|sin|ya no quiero|no quiero|no debe aparecer|no pongas|no incluyas)\b/.test(clause);
const contextualRemoval=clause=>/\b(?:borr\w*|elimin\w*|quit\w*|retir\w*|suprim\w*)\b.{0,35}\b(?:esto|eso|esta seccion|esa seccion|este bloque|ese bloque|esta parte|esa parte)\b/.test(clause)&&!/\b(foto|imagen|galeria|portada|sobre|hoja|itinerario|vestimenta|regalos|padres|padrinos|fecha)\b/.test(clause);
export function whatsappChangeRequested(prompt){return clauses(prompt).some(clause=>!protectedClause(clause)&&((target(clause)&&/\b(?:quit\w*|elimin\w*|borr\w*|retir\w*|suprim\w*|desactiv\w*|cambi\w*|reemplaz\w*|sustitu\w*|modific\w*|actualiz\w*|solo|unicamente|sin|no quiero|no pongas|no incluyas)\b/.test(clause))||contextualRemoval(clause)))}
export function whatsappRemovalRequested(prompt){return clauses(prompt).some(clause=>!protectedClause(clause)&&((target(clause)&&removal(clause))||contextualRemoval(clause)))}
export function preserveWhatsappConfirmation(proposal,previous,prompt){
 if(whatsappRemovalRequested(prompt)){
  // Remove only our own restoration blocks; the model handles other authored sections.
  const html=String(proposal.html).replace(/<section\b[^>]*\bdata-preserved-whatsapp(?=[\s=>])[^>]*>[\s\S]*?<\/section\s*>/gi,'');
  return html===proposal.html?proposal:{...proposal,html};
 }
 if(!previous||whatsappChangeRequested(prompt))return proposal;
 const old=links(previous.html),current=links(proposal.html);
 const missing=old.filter((link,index)=>old.findIndex(item=>item.url===link.url)===index&&!current.some(item=>item.url===link.url));
 if(!missing.length)return proposal;
 // Reuse only previously validated links, never model-invented contact information.
 const section=`<section data-preserved-whatsapp data-reveal style="padding:3rem 1.25rem;text-align:center"><h2>Confirmar asistencia</h2><p>Confirma tu asistencia por WhatsApp.</p><div style="display:flex;flex-wrap:wrap;justify-content:center;gap:1rem">${missing.map(link=>link.html).join('')}</div></section>`;
 const html=/<\/main\s*>/i.test(proposal.html)?proposal.html.replace(/<\/main\s*>/i,section+'</main>'):proposal.html+section;
 return {...proposal,html};
}
