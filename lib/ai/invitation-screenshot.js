import {isMediaSource,MEDIA_ORIGIN,cloudinaryNetworkDisabled} from '../media/source.js';
import 'server-only';
import {resolveR2Delivery,r2OriginalUrl} from '../media/r2-delivery.js';
import {readFile,access} from 'node:fs/promises';
import path from 'node:path';
import {z} from 'zod';
import sharp from 'sharp';
import {AppError,ValidationError} from '../errors.js';
import {coverOutputSchema,coverDocument} from './cover-code.js';
import {artworkReference} from './artwork-prompts.js';
import {aiFeaturesSchema} from './feature-settings.js';
import {videoOpeningSchema,openingReady,videoBodyDocument} from './video-opening.js';
const media=z.string().max(2000).refine(v=>isMediaSource(v,'media'));
export const screenshotInputSchema=z.object({cover:coverOutputSchema,imageUrl:artworkReference.default(''),floral:artworkReference.default(''),gallery:z.array(z.object({id:z.string().max(100).optional(),fileName:z.string().max(255).optional(),url:artworkReference,alt:z.string().max(300).default(''),source:z.enum(['uploaded','generated']).optional()})).max(40).default([]),videos:z.array(z.object({id:z.string().max(100),url:media,fileName:z.string().max(255),title:z.string().max(160).default('')})).max(10).default([]),features:aiFeaturesSchema.optional(),videoOpening:videoOpeningSchema.optional(),title:z.string().max(260).default(''),subtitle:z.string().max(160).default(''),date:z.string().max(160).default('')}).strict();
export const SCREENSHOT_ORIGIN='https://momentlyevents.vercel.app';
export const SCREENSHOT_WIDTH=390;
const localAssets={'/ai/invitation-runtime.js':'application/javascript','/fonts/allura.ttf':'font/ttf','/fonts/cormorant-garamond.ttf':'font/ttf','/fonts/manrope.ttf':'font/ttf','/fonts/chellatype.ttf':'font/ttf'};
const localAssetBodies={
 '/fonts/chellatype.ttf':()=>readFile(path.join(process.cwd(),'public/fonts/chellatype.ttf')),
 '/ai/invitation-runtime.js':()=>readFile(path.join(process.cwd(),'public/ai/invitation-runtime.js')),
 '/fonts/allura.ttf':()=>readFile(path.join(process.cwd(),'public/fonts/allura.ttf')),
 '/fonts/cormorant-garamond.ttf':()=>readFile(path.join(process.cwd(),'public/fonts/cormorant-garamond.ttf')),
 '/fonts/manrope.ttf':()=>readFile(path.join(process.cwd(),'public/fonts/manrope.ttf')),
};
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function screenshotRequestAllowed(value,type,method='GET'){
 if(method!=='GET')return false;
 try{const url=new URL(value);if(url.username||url.password||url.port)return false;
 if(url.origin===SCREENSHOT_ORIGIN){if(url.pathname==='/api/media/delivery')return ['image','media'].includes(type)&&isMediaSource(url.searchParams.get('src'),'any')&&(!url.searchParams.has('w')||/^(480|800|1200|1600)$/.test(url.searchParams.get('w')))&&[...url.searchParams.keys()].every(k=>['src','w'].includes(k));return Boolean(localAssets[url.pathname])&&!url.search;}
 if(['image','media'].includes(type)&&isMediaSource(value,'any')&&url.origin===MEDIA_ORIGIN)return true;
 return !cloudinaryNetworkDisabled()&&['image','media'].includes(type)&&url.origin==='https://res.cloudinary.com'&&/^\/[\w-]+\/(image|video)\/upload\//.test(url.pathname);
 }catch{return false}
}
export function screenshotDocument(data){
 let doc=coverDocument(data.cover,data.imageUrl,SCREENSHOT_ORIGIN,{fullInvitation:true,floral:data.floral,gallery:data.gallery,videos:data.videos,featurePreview:data.features});
 if(data.videoOpening?.mode==='video'&&openingReady(data.videoOpening)){
  doc=videoBodyDocument(doc,true);
  const sheet=`<section data-capture-sheet style="height:844px;position:relative;overflow:hidden;background:#eee9df"><img src="${escape(r2OriginalUrl(data.videoOpening.sheetUrl))}" alt="Hoja de la invitación" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"><div style="position:absolute;top:50%;left:15%;width:70%;transform:translateY(-50%);text-align:center;color:${data.videoOpening.textColor||'#382C22'}"><p style="font-family:Cormorant,Georgia,serif;font-size:14px">${escape(data.subtitle)}</p><h1 style="font-family:Allura,Georgia,serif;font-size:30px;font-weight:400;line-height:1.15;overflow-wrap:anywhere">${escape(data.title)}</h1><p style="font-family:Cormorant,Georgia,serif;font-size:14px">${escape(data.date)}</p></div></section>`;
  doc=doc.replace(/(<body\b[^>]*>)/,(_,body)=>body+sheet);
 }
 return doc;
}
export async function launchScreenshotBrowser(){
 const {chromium:playwright}=await import('playwright-core');
 if(process.platform==='darwin'){
  const executablePath='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  try{await access(executablePath)}catch{throw new AppError('Para capturar en este equipo, instala Google Chrome. En Vercel se usa el navegador de servidor.',503)}
  return playwright.launch({executablePath,headless:true,args:['--disable-gpu']});
 }
 const {default:chromium}=await import('@sparticuz/chromium');
 return playwright.launch({executablePath:await chromium.executablePath(),headless:true,args:chromium.args});
}
let capturing=false;
export async function captureInvitation(raw,{launch=launchScreenshotBrowser}={}){
 const parsed=screenshotInputSchema.safeParse(raw);if(!parsed.success)throw new ValidationError('Revisa el diseño y los recursos antes de capturar la invitación.');
 if(capturing)throw new AppError('Ya hay una captura en curso. Espera a que termine.',409,'capture_busy');
 capturing=true;let browser;
 try{
  browser=await launch();const context=await browser.newContext({viewport:{width:SCREENSHOT_WIDTH,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce',locale:'es-MX',timezoneId:'America/Monterrey'});
  // Only bundled fonts/runtime and Cloudinary uploads can load. No app APIs,
  // navigation, remote scripts, cookies, POSTs or redirects are allowed.
  await context.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url());
   if(!screenshotRequestAllowed(request.url(),request.resourceType(),request.method()))return route.abort();
   if(url.origin===SCREENSHOT_ORIGIN&&url.pathname==='/api/media/delivery'){try{const target=await resolveR2Delivery(url.searchParams.get('src'),url.searchParams.get('w'));if(!isMediaSource(target,'any'))return route.abort();const response=await fetch(target,{redirect:'error',signal:AbortSignal.timeout(15000)});if(!response.ok)return route.abort();return route.fulfill({status:200,contentType:response.headers.get('content-type')||'application/octet-stream',body:Buffer.from(await response.arrayBuffer())});}catch{return route.abort();}}
   if(url.origin===SCREENSHOT_ORIGIN){const body=await localAssetBodies[url.pathname]();return route.fulfill({status:200,contentType:localAssets[url.pathname],body})}
   try{const result=await route.fetch({maxRedirects:0,timeout:15000});if(result.status()>=300&&result.status()<400)return route.abort();return route.fulfill({response:result})}catch{return route.abort()}
  });
  await context.routeWebSocket('**/*',socket=>socket.close());
  const page=await context.newPage();page.setDefaultTimeout(20000);
  await page.setContent(screenshotDocument(parsed.data),{waitUntil:'load',timeout:35000});
  await page.addStyleTag({content:'html{scroll-behavior:auto!important;--momently-screen-height:844px}html,body{max-width:390px!important;overflow-x:clip!important}*,*::before,*::after{transition:none!important;caret-color:transparent!important}[data-reveal],.momently-reveals [data-reveal]{opacity:1!important;transform:none!important;visibility:visible!important}'});
  await page.evaluate(async()=>{
   document.querySelectorAll('video,audio').forEach(media=>{media.pause();media.preload='none'});
   document.querySelectorAll('img').forEach(img=>{img.loading='eager';img.decoding='sync'});
   await Promise.race([document.fonts.ready,new Promise(resolve=>setTimeout(resolve,5000))]);
   await Promise.race([Promise.all([...document.images].map(img=>img.complete?null:new Promise(resolve=>{img.onload=resolve;img.onerror=resolve}))),new Promise(resolve=>setTimeout(resolve,15000))]);
   for(const animation of document.getAnimations()){try{if(Number.isFinite(animation.effect?.getComputedTiming().iterations))animation.finish()}catch{/* Some browser-managed animations cannot finish. */}}
   window.scrollTo(0,0);
  });
  await page.waitForTimeout(250);
  const dimensions=await page.evaluate(()=>({height:Math.max(document.body.scrollHeight,document.documentElement.scrollHeight),missing:[...document.images].filter(img=>!img.complete||!img.naturalWidth).length}));
  if(dimensions.height>60000)throw new AppError('La invitación supera 60 000 píxeles de alto. No se descargó una captura incompleta.',413,'capture_too_tall');
  const png=await page.screenshot({type:'png',fullPage:true,animations:'disabled',timeout:25000});
  let buffer=png,type='image/png',extension='png';
  // Stay below the serverless response-size limit without cutting the page.
  if(png.length>4000000){buffer=await sharp(png,{limitInputPixels:40000000}).jpeg({quality:90,mozjpeg:true}).toBuffer();type='image/jpeg';extension='jpg'}
  if(buffer.length>4000000)throw new AppError('La captura completa es demasiado pesada para descargarla desde el servidor.',413,'capture_too_large');
  return {buffer,type,extension,width:SCREENSHOT_WIDTH,height:dimensions.height,missingImages:dimensions.missing};
 }finally{try{await browser?.close()}finally{capturing=false}}
}
