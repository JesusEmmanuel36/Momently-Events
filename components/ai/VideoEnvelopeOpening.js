'use client';
import {cloudinaryImage,cloudinaryVideo} from '@/lib/media/cloudinary';
import {useRef,useState,useEffect} from 'react';
import styles from './VideoEnvelopeOpening.module.css';
export default function VideoEnvelopeOpening({opening,title,subtitle,date,onOpened,onPlayMusic,children,desktop=false,publicMode=false}){
 const [phase,setPhase]=useState('closed'),[error,setError]=useState('');const video=useRef(null),body=useRef(null);
 const finish=()=>setPhase('final');
 useEffect(()=>{if(phase==='final')onOpened?.()},[phase,onOpened]);
 function open(){onPlayMusic?.();if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return}setPhase('playing');setError('');const promise=video.current?.play();promise?.catch(()=>{setError('No se pudo reproducir la apertura. Puedes continuar a tu invitación.');finish()})}
 return <div className={styles.wrapper}><section className={`${styles.scene} ${publicMode?styles.public:desktop?styles.desktop:''}`} aria-label="Apertura de invitación en video" data-video-opening-phase={phase}>
 {/* Raw media keeps matching frames and video composition identical. */}
 {/* eslint-disable-next-line @next/next/no-img-element */}
 <img className={styles.frame} src={cloudinaryImage(phase==='final'?opening.sheetUrl:opening.closedUrl,{width:1200})} alt={phase==='final'?'Hoja de la invitación':'Sobre cerrado'} fetchPriority="high"/>
 {/* eslint-disable-next-line @next/next/no-img-element */}
 <img src={cloudinaryImage(opening.sheetUrl,{width:1200})} alt="" aria-hidden="true" style={{display:'none'}}/>
 <video ref={video} className={styles.video} style={{opacity:phase==='playing'?1:0}} src={cloudinaryVideo(opening.videoUrl)} poster={cloudinaryImage(opening.closedUrl,{width:1200})} muted playsInline preload="none" onEnded={finish} onError={()=>{if(phase==='playing'){setError('El video no pudo cargarse. La invitación está disponible.');finish()}}} aria-hidden="true"/>
 {phase==='closed'&&<button className={styles.openButton} type="button" onClick={open}>Abrir invitación</button>}
 {phase==='playing'&&<button className={styles.skip} type="button" onClick={()=>{video.current?.pause();finish()}}>Saltar apertura</button>}
 {phase==='final'&&<><div className={styles.copy} style={{color:opening.textColor||'#382C22'}}><p>{subtitle}</p><h1>{title}</h1>{date&&<p>{date}</p>}</div><button type="button" className={styles.details} onClick={()=>body.current?.scrollIntoView({behavior:'smooth',block:'start'})}>Ver detalles ↓</button></>}
 {error&&<p role="status" className={styles.error}>{error}</p>}
 </section>{phase==='final'&&<div ref={body}>{children}</div>}</div>;
}
