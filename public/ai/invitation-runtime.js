/* Trusted Momently preview runtime. Generated code never executes JavaScript. */
(()=>{'use strict';
 const live=document.body.dataset.momentlyLive==='true';
 // Only the trusted runtime wires dialogs; generated designs contain declarative HTML.
 let activePopup=null,popupTrigger=null;
 function positionPopup(top=0,height=window.innerHeight){
  if(!activePopup)return;
  activePopup.style.setProperty('--momently-popup-top',Math.max(0,top)+height/2+'px');
  activePopup.style.setProperty('--momently-popup-height',Math.max(180,height-32)+'px');
 }
 window.addEventListener('message',event=>{
  if(event.source!==parent||event.data?.type!=='momently:popup-viewport')return;
  const {top,height}=event.data;
  if(Number.isFinite(top)&&Number.isFinite(height)&&top>=0&&top<=100000&&height>=180&&height<=3000)positionPopup(top,height);
 });
 document.querySelectorAll('dialog[data-popup]').forEach(dialog=>{
  dialog.removeAttribute('open');dialog.classList.add('momently-popup');
  if(!dialog.querySelector('[data-popup-close]')){const close=document.createElement('button');close.type='button';close.dataset.popupClose='';close.textContent='Cerrar';dialog.prepend(close)}
  dialog.addEventListener('close',()=>{if(activePopup===dialog){activePopup=null;if(live)parent.postMessage({type:'momently:popup-closed'},'*');popupTrigger?.focus({preventScroll:true});popupTrigger=null}});
 });
 document.addEventListener('click',event=>{
  const opener=event.target.closest('button[data-popup-open]');
  if(opener){
   const id=opener.dataset.popupOpen;if(!/^[a-zA-Z][\w-]{0,99}$/.test(id||''))return;
   const dialog=document.getElementById(id);if(!dialog?.matches('dialog[data-popup]')||typeof dialog.showModal!=='function')return;
   event.preventDefault();activePopup?.close();popupTrigger=opener;activePopup=dialog;
   positionPopup(live?Math.max(0,opener.getBoundingClientRect().top-150):0,live?844:window.innerHeight);
   dialog.showModal();if(live)parent.postMessage({type:'momently:popup-viewport-request'},'*');return;
  }
  const closer=event.target.closest('button[data-popup-close]');if(closer?.closest('dialog[data-popup]')===activePopup){event.preventDefault();activePopup?.close()}
 });

 // Optimized delivery can fail on accounts with strict transformations: retry the stored original once.
 document.addEventListener('error',event=>{const img=event.target;if(img.tagName==='IMG'&&img.dataset.mediaOriginal){const original=img.dataset.mediaOriginal;delete img.dataset.mediaOriginal;img.removeAttribute('srcset');img.src=original}},true);
 document.querySelectorAll('img[data-media-original]').forEach(img=>{if(img.complete&&img.naturalWidth===0)img.dispatchEvent(new Event('error'))});
 const backgrounds=(()=>{try{return JSON.parse(document.body.dataset.momentlyMediaFallback||'{}')}catch{return{}}})();
 const checkedBackgrounds=new Set();
 const backgroundObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{if(!entry.isIntersecting)return;backgroundObserver.unobserve(entry.target);const style=getComputedStyle(entry.target).backgroundImage;Object.entries(backgrounds).forEach(([url,original])=>{if(!style.includes(url)||checkedBackgrounds.has(url))return;checkedBackgrounds.add(url);const probe=new Image();probe.onerror=()=>{for(const sheet of document.styleSheets){try{const walk=rules=>{for(const rule of rules){if(rule.style?.backgroundImage?.includes(url))rule.style.backgroundImage=rule.style.backgroundImage.replaceAll(url,original);if(rule.cssRules)walk(rule.cssRules)}};walk(sheet.cssRules)}catch{}}document.querySelectorAll('[style]').forEach(node=>{if(node.style.backgroundImage.includes(url))node.style.backgroundImage=node.style.backgroundImage.replaceAll(url,original)})};probe.src=url})}),{rootMargin:'200px'});
 if(Object.keys(backgrounds).length)document.querySelectorAll('section,main,header,[style]').forEach(node=>backgroundObserver.observe(node));
 function deliverPhoto(img,item,full=false){if(item.original&&item.original!==item.url)img.dataset.mediaOriginal=item.original;img.loading=full?'eager':'lazy';if(!full&&item.srcSet){img.srcset=item.srcSet;img.sizes=item.sizes||'100vw'}else img.removeAttribute('srcset');img.src=full?(item.fullUrl||item.url):item.url;img.decoding='async'}

 const floralUrl=document.body.dataset.momentlyFloral;
 if(floralUrl){
  const root=document.querySelector('main')||document.body;
  const sections=[...root.querySelectorAll('section')].filter(section=>!section.parentElement.closest('section'));
  let welcome=sections[1];
  if(!welcome){welcome=document.createElement('section');welcome.style.cssText='padding:3rem 1.5rem;text-align:center';if(sections[0])sections[0].after(welcome);else root.append(welcome)}
  let slot=welcome.querySelector('[data-floral-slot]');
  if(!slot){slot=document.createElement('div');slot.setAttribute('data-floral-slot','');welcome.prepend(slot)}
  document.querySelectorAll('[data-floral-slot]').forEach(other=>{if(other!==slot)other.remove()});
  welcome.querySelectorAll('svg').forEach(svg=>{if(!svg.closest('a,button'))svg.remove()});
  document.querySelectorAll('img').forEach(img=>{if(img.getAttribute('src')===floralUrl||(img.dataset.mediaOriginal&&img.dataset.mediaOriginal===document.body.dataset.momentlyFloralOriginal)||img.classList.contains('momently-floral-artwork'))img.remove()});
  slot.classList.add('momently-floral-slot');slot.replaceChildren();
  const floral=document.createElement('img');floral.dataset.mediaOriginal=document.body.dataset.momentlyFloralOriginal||'';floral.src=floralUrl;floral.alt='';floral.setAttribute('aria-hidden','true');floral.className='momently-floral-artwork';floral.loading='lazy';slot.append(floral);
 }else document.querySelectorAll('[data-floral-slot]').forEach(slot=>slot.remove());

 if(live){document.querySelectorAll('form').forEach(form=>{const section=form.closest('section');if(section&&section.querySelectorAll('h1,[data-calendar],[data-gallery]').length===0)section.remove();else form.remove()});
 const sendHeight=()=>parent.postMessage({type:'momently:height',height:Math.ceil(document.documentElement.getBoundingClientRect().height)},'*');
 new ResizeObserver(sendHeight).observe(document.body);window.addEventListener('load',sendHeight);
 window.addEventListener('message',event=>{if(event.source!==parent||event.data?.type!=='momently:viewport')return;const height=Number(event.data.height);if(height>=300&&height<=2000)document.documentElement.style.setProperty('--momently-screen-height',height+'px')});
 document.querySelectorAll('a[href="#rsvp"],a[href="#tu-pase"]').forEach(link=>link.addEventListener('click',event=>{event.preventDefault();parent.postMessage({type:'momently:confirm'},'*')}));}
 const videos=(()=>{try{return JSON.parse(document.body.dataset.momentlyVideos||'[]')}catch{return[]}})();
 const placedVideos=new Set();
 function placeVideo(root,item){root.replaceChildren();if(item.title){const title=document.createElement('h2');title.textContent=item.title;root.append(title)}const video=document.createElement('video');video.src=item.url;video.controls=true;video.playsInline=true;video.preload='none';video.addEventListener('error',()=>{if(item.original&&video.getAttribute('src')!==item.original){video.src=item.original;video.play().catch(()=>{})}});video.style.cssText='display:block;width:100%;max-height:80vh;border-radius:12px';root.append(video);placedVideos.add(item.id)}
 document.querySelectorAll('[data-video-id]').forEach(root=>{const item=videos.find(v=>v.id===root.dataset.videoId);if(item)placeVideo(root,item);else root.remove()});
 videos.filter(item=>!placedVideos.has(item.id)).forEach(item=>{const section=document.createElement('section');section.style.cssText='padding:3rem 1.5rem;max-width:900px;margin:auto;text-align:center';placeVideo(section,item);document.body.append(section)});
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 document.querySelectorAll('a[href]').forEach(link=>{if(/^https:\/\//i.test(link.getAttribute('href')||'')){link.target='_blank';link.rel='noopener noreferrer'}});
 document.querySelectorAll('img').forEach(img=>{if(!img.getAttribute('src')&&!img.closest('[data-gallery-photo]'))img.remove()});
 const gallery=(()=>{try{return JSON.parse(document.body.dataset.momentlyGallery||'[]')}catch{return[]}})();
 function announce(text,near){let node=near?.querySelector('[data-preview-status]');if(!node){node=document.createElement('p');node.setAttribute('data-preview-status','');node.setAttribute('role','status');(near||document.body).append(node)}node.textContent=text}
 document.addEventListener('submit',event=>{event.preventDefault();const form=event.target;if(!(form instanceof HTMLFormElement))return;if(!form.reportValidity())return;announce(form.hasAttribute('data-preview-song')?'Vista previa: la canción no se envió ni guardó.':'Vista previa: tu respuesta no se envió ni guardó.',form)},true);
 document.querySelectorAll('[data-calendar]').forEach(root=>{const raw=root.dataset.calendar;if(!/^\d{4}-\d{2}-\d{2}$/.test(raw||''))return root.remove();const date=new Date(raw+'T00:00:00Z');if(Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==raw)return root.remove();const year=date.getUTCFullYear(),month=date.getUTCMonth(),selected=date.getUTCDate();root.classList.add('momently-calendar');root.replaceChildren();const title=document.createElement('h3');title.textContent=new Intl.DateTimeFormat('es-MX',{month:'long',year:'numeric',timeZone:'UTC'}).format(date);const normalizeHeading=text=>String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\bde\b/g,'').replace(/[^a-z0-9]/g,'');const scope=root.closest('section')||root.parentElement;const existingHeading=[...scope.querySelectorAll('h1,h2,h3,h4,p,span,div')].some(node=>node!==root&&!node.contains(root)&&!root.contains(node)&&!node.closest('button,a')&&(node.compareDocumentPosition(root)&Node.DOCUMENT_POSITION_FOLLOWING)&&normalizeHeading(node.textContent)===normalizeHeading(title.textContent));if(!existingHeading)root.append(title);const grid=document.createElement('div');grid.className='momently-calendar-grid';grid.setAttribute('role','grid');grid.setAttribute('aria-label',title.textContent);for(const day of ['L','M','M','J','V','S','D']){const cell=document.createElement('span');cell.className='momently-calendar-weekday';cell.textContent=day;grid.append(cell)}const offset=(new Date(Date.UTC(year,month,1)).getUTCDay()+6)%7;for(let i=0;i<offset;i++)grid.append(document.createElement('span'));const total=new Date(Date.UTC(year,month+1,0)).getUTCDate();for(let day=1;day<=total;day++){const cell=document.createElement('span');cell.className='momently-calendar-day';cell.textContent=String(day);cell.setAttribute('role','gridcell');if(day===selected){cell.classList.add('is-selected');cell.setAttribute('aria-selected','true');cell.setAttribute('aria-label',day+' · fecha de la celebración')}grid.append(cell)}root.append(grid)});
 const counters=[...document.querySelectorAll('[data-countdown]')].map(root=>({root,date:Date.parse(root.dataset.countdown)})).filter(({root,date})=>{if(!Number.isFinite(date)){root.remove();return false}return true});
 function tick(){for(const{root,date}of counters){const seconds=Math.max(0,Math.floor((date-Date.now())/1000));const parts={days:Math.floor(seconds/86400),hours:Math.floor(seconds/3600)%24,minutes:Math.floor(seconds/60)%60,seconds:seconds%60};for(const[key,value]of Object.entries(parts))root.querySelectorAll('[data-countdown-part="'+key+'"]').forEach(node=>{node.textContent=String(value).padStart(2,'0')})}}tick();if(counters.length)setInterval(tick,1000);
 const photoById=new Map(gallery.map((item,index)=>[item.id,{item,index}]));
 const explicitIndexes=root=>[...new Set((root.dataset.galleryIds||'').split(',').map(id=>photoById.get(id.trim())?.index).filter(index=>index!==undefined))];
 const reserved=new Set();
 document.querySelectorAll('[data-gallery-photo]').forEach(root=>{const match=photoById.get(root.dataset.galleryPhoto);if(match)reserved.add(match.index)});
 document.querySelectorAll('[data-gallery][data-gallery-ids]').forEach(root=>explicitIndexes(root).forEach(index=>reserved.add(index)));
 let active=0,lastFocus,activeSet=gallery.map((_,index)=>index);const dialog=document.createElement('dialog');dialog.className='momently-gallery-dialog';const photo=document.createElement('img');const close=document.createElement('button');close.type='button';close.textContent='Cerrar';close.setAttribute('aria-label','Cerrar fotografía');const prev=document.createElement('button');prev.type='button';prev.textContent='Anterior';const next=document.createElement('button');next.type='button';next.textContent='Siguiente';const caption=document.createElement('p');const nav=document.createElement('div');nav.append(prev,caption,next);dialog.append(close,photo,nav);
 function show(index,selection){if(selection)activeSet=selection;if(!activeSet.length||!gallery[index])return;active=index;deliverPhoto(photo,gallery[active],true);photo.alt=gallery[active].alt||'Fotografía '+(active+1);caption.textContent=(activeSet.indexOf(active)+1)+' / '+activeSet.length;prev.disabled=next.disabled=activeSet.length<2;if(!dialog.open){lastFocus=document.activeElement;dialog.showModal();close.focus()}}
 function move(step){const position=activeSet.indexOf(active);show(activeSet[(position+step+activeSet.length)%activeSet.length])}
 close.addEventListener('click',()=>dialog.close());prev.addEventListener('click',()=>move(-1));next.addEventListener('click',()=>move(1));dialog.addEventListener('close',()=>lastFocus?.focus());dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});dialog.addEventListener('keydown',event=>{if(event.key==='ArrowRight')move(1);if(event.key==='ArrowLeft')move(-1)});
 if(gallery.length)document.body.append(dialog);
 document.querySelectorAll('[data-gallery-photo]').forEach(root=>{
  const match=photoById.get(root.dataset.galleryPhoto);if(!match){const section=root.closest('[data-photo-section]');(section||root).remove();return}
  const {item,index}=match;let img=root.tagName==='IMG'?root:root.querySelector('img');if(!img){img=document.createElement('img');root.prepend(img)}
  deliverPhoto(img,item);img.alt=img.getAttribute('alt')||item.alt||'Fotografía';img.loading='lazy';img.classList.add('momently-gallery-photo');img.tabIndex=0;img.setAttribute('role','button');img.setAttribute('aria-label','Ampliar fotografía: '+img.alt);img.addEventListener('click',()=>show(index,[index]));img.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();show(index,[index])}});
 });
 document.querySelectorAll('[data-gallery]').forEach(root=>{
  const selection=root.hasAttribute('data-gallery-ids')?explicitIndexes(root):gallery.map((_,index)=>index).filter(index=>root.dataset.galleryIncludeUsed==='true'||!reserved.has(index));
  if(!selection.length){const section=root.closest('section');if(section&&!section.querySelector('[data-gallery-photo]'))section.remove();else root.remove();return}
  selection.forEach(index=>reserved.add(index));root.replaceChildren();root.classList.add('momently-gallery');selection.forEach(index=>{const item=gallery[index],button=document.createElement('button');button.type='button';button.setAttribute('aria-label','Ampliar fotografía '+(index+1));const img=document.createElement('img');deliverPhoto(img,item);img.alt=item.alt||'Fotografía '+(index+1);img.loading='lazy';button.append(img);button.addEventListener('click',()=>show(index,selection));root.append(button)});
 });
 document.addEventListener('click',async event=>{const button=event.target.closest('[data-copy],[data-copy-target],[data-calendar-add]');if(!button)return;event.preventDefault();if(button.hasAttribute('data-calendar-add')){const raw=button.dataset.calendarAdd;if(!/^\d{4}-\d{2}-\d{2}$/.test(raw||''))return;const start=new Date(raw+'T00:00:00Z');if(Number.isNaN(start.getTime()))return;const end=new Date(start.getTime()+86400000),fmt=d=>d.toISOString().slice(0,10).replaceAll('-','');const url=new URL('https://calendar.google.com/calendar/render');url.searchParams.set('action','TEMPLATE');url.searchParams.set('text',button.dataset.eventTitle||'Mi celebración');url.searchParams.set('dates',fmt(start)+'/'+fmt(end));window.open(url.href,'_blank','noopener,noreferrer');return}let value=button.dataset.copy;if(!value&&button.dataset.copyTarget){try{value=document.querySelector(button.dataset.copyTarget)?.textContent?.trim()}catch{return}}if(!value)return;try{await navigator.clipboard.writeText(value);announce('Datos copiados.',button.parentElement)}catch{const field=document.createElement('textarea');field.value=value;field.setAttribute('readonly','');field.style.position='fixed';field.style.left='-9999px';document.body.append(field);field.select();let copied=false;try{copied=document.execCommand('copy')}catch{copied=false}field.remove();announce(copied?'Datos copiados.':'Selecciona y copia los datos mostrados.',button.parentElement)}});
 if(!reduced&&'IntersectionObserver'in window){document.documentElement.classList.add('momently-reveals');const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('is-visible');observer.unobserve(entry.target)}}),{threshold:0,rootMargin:'0px 0px -24px 0px'});document.querySelectorAll('[data-reveal]').forEach(node=>observer.observe(node))}
})();
