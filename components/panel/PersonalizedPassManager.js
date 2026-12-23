"use client";
import {PassSeatFields} from "./PassSeatFields";
import {passSeatLabel} from "@/lib/event-passes/seat-breakdown";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {Ticket,Users,Search,Plus,Link as LinkIcon,Share2,ExternalLink,Pencil,Trash2,Check,ArrowLeft,ChevronDown} from "lucide-react";
import styles from "./PersonalizedPassManager.module.css";

export function PersonalizedPassManager({ eventId, initialGuests, slug = "alejandra-y-david", confirmationMode = "panel" }) {
  const router = useRouter();
  const formRef=useRef(null),feedbackRef=useRef(null);
  const [search,setSearch]=useState('');
  const [lastSaved,setLastSaved]=useState(null);
  const [guests, setGuests] = useState(initialGuests);
  const [editing, setEditing] = useState(null);
  const [formRevision,setFormRevision]=useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copiedLink, setCopiedLink] = useState("");
  const [shareDraft, setShareDraft] = useState("");
  useEffect(()=>{if(shareDraft||copiedLink)feedbackRef.current?.scrollIntoView({behavior:"smooth",block:"nearest"})},[shareDraft,copiedLink]);
  const endpoint = `/api/panel/events/${eventId}/passes`;
  const path = token => `/eventos/${slug}/pase/${token}`;
  async function save(event) {
    event.preventDefault(); if (busy) return;
    const formElement = event.currentTarget;
    const values = new FormData(formElement);
    const data = {...Object.fromEntries(values),groupName:editing?.groupName||"",notes:editing?.notes||""}; data.allowedSeats = Number(data.allowedSeats);data.seatBreakdown=values.has("splitSeats")?{adults:Number(values.get("adultSeats")),children:Number(values.get("childSeats"))}:null;delete data.splitSeats;delete data.adultSeats;delete data.childSeats;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(editing ? `${endpoint}/${editing.id}` : endpoint, { method: editing ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      const result = await response.json();
      if (!response.ok || !result.passToken) throw new Error(result.error || "No pudimos guardar el pase.");
      setGuests(current => editing ? current.map(item => item.id === editing.id ? result : item) : [result, ...current]);
      setLastSaved(result);setEditing(null); setFormRevision(v=>v+1); formElement.reset(); setNotice("Pase guardado. Ya puedes compartirlo o copiar su enlace."); router.refresh();
    } catch (failure) { setError(failure.message || "Revisa tu conexión."); }
    finally { setBusy(false); }
  }
  async function generate(guest) {
    if (busy) return; setBusy(true); setError("");
    try {
      const response = await fetch(`${endpoint}/${guest.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ displayName: guest.displayName, allowedSeats: guest.allowedSeats, ...(guest.seatBreakdown?{seatBreakdown:guest.seatBreakdown}:{}), phone: guest.phone || "", groupName: guest.groupName || "", tableNumber: guest.tableNumber || "", notes: guest.notes || "" }) });
      const result = await response.json();
      if (!response.ok || !result.passToken) throw new Error(result.error || "No pudimos generar el enlace.");
      setGuests(current => current.map(item => item.id === guest.id ? result : item));setNotice("Enlace generado.");router.refresh();
    } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  async function copy(guest) {
    const link = new URL(path(guest.passToken), window.location.origin).href;
    setCopiedLink(link);
    try { await navigator.clipboard.writeText(link);setNotice(`Enlace copiado para ${guest.displayName}.`); }
    catch { setNotice("Puedes copiar manualmente el enlace de abajo."); }
  }
  async function share(guest) {
    const url = new URL(path(guest.passToken), window.location.origin).href;
    const text = `¡Me encantaría contar contigo en esta fecha tan especial! ✨

${guest.displayName}, aquí tienes tu pase personalizado con ${guest.allowedSeats} ${guest.allowedSeats === 1 ? "lugar reservado" : "lugares reservados"}. ${passSeatLabel(guest)?"Distribución: "+passSeatLabel(guest)+". ":""}Abre la invitación para conocer los detalles y confirmar tu asistencia.`;
    setShareDraft("");
    setNotice("");
    if (navigator.share) {
      try {
        await navigator.share({ title: "Tu invitación personalizada", text, url });
        return;
      } catch (failure) {
        if (failure.name === "AbortError") return;
      }
    }
    setShareDraft(`${text}\n\n${url}`);
    setNotice("Elige WhatsApp o copia el mensaje para enviarlo por la aplicación que prefieras.");
  }
  async function copyShareMessage() {
    try {
      await navigator.clipboard.writeText(shareDraft);
      setNotice("Mensaje y enlace copiados. Ya puedes pegarlos en la aplicación que prefieras.");
    } catch {
      setNotice("Selecciona y copia manualmente el mensaje de abajo.");
    }
  }
  async function remove(guest) {
    if (busy || !confirm(`¿Eliminar el pase de ${guest.displayName}? Su enlace dejará de funcionar; sus confirmaciones existentes se conservarán.`)) return;
    setBusy(true);setError("");
    try {
      const response = await fetch(`${endpoint}/${guest.id}`, { method: "DELETE" }); const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "No pudimos eliminar el pase.");
      setGuests(current => current.filter(item => item.id !== guest.id));if(lastSaved?.id===guest.id)setLastSaved(null); if (editing?.id === guest.id) setEditing(null); router.refresh();
    } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  function editGuest(guest){setEditing(guest);setError('');setNotice('');setLastSaved(null);requestAnimationFrame(()=>{formRef.current?.scrollIntoView({behavior:'smooth',block:'start'});formRef.current?.querySelector('input[name="displayName"]')?.focus({preventScroll:true})})}
  const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const visible=guests.filter(guest=>normalize([guest.displayName,guest.phone,guest.tableNumber].join(' ')).includes(normalize(search)));
  const totalSeats=guests.reduce((sum,guest)=>sum+Number(guest.allowedSeats||0),0);
  return <div className={styles.manager}>
    <div className={styles.overview}><div className={styles.overviewIntro}><span className={styles.headerIcon}><Ticket size={22}/></span><div><h2>Un pase, una bienvenida personal</h2><p>Crea el pase y comparte su enlace con tu invitado.</p></div></div><div className={styles.metrics}><div><strong>{guests.length}</strong><span>Pases creados</span></div><div><strong>{totalSeats}</strong><span>Lugares asignados</span></div></div></div>
    <div className={styles.layout}>
    <section className={styles.editor} ref={formRef}>
      <header className={styles.sectionHeading}><span className={styles.headerIcon}>{editing?<Pencil size={19}/>:<Plus size={21}/>}</span><div><h2>{editing ? "Editar pase" : "Crear un pase"}</h2><p>{editing?"Actualiza los datos de tu invitado.":"Solo necesitas un nombre y sus lugares."}</p></div></header>
      {editing&&<button type="button" className={styles.backButton} onClick={()=>{setEditing(null);setError('')}} disabled={busy}><ArrowLeft size={15}/> Volver a crear un pase</button>}
      <form className={`form ${styles.form}`} key={(editing?.id || "new")+":"+formRevision} onSubmit={save}>
        <label>¿Para quién es el pase?<input name="displayName" minLength={2} maxLength={100} required defaultValue={editing?.displayName || ""} placeholder="Ej. Familia López o Ana García" autoComplete="off"/></label>
        <div className={styles.seatGroup}><div className={styles.fieldHeading}><Users size={17}/><span>Sus lugares</span></div><p className={styles.fieldHint}>Incluye también a quien recibe el pase.</p><PassSeatFields guest={editing} whatsapp={confirmationMode==="whatsapp"}/></div>
        <details className={styles.optional} open={editing&&(Boolean(editing.phone)||Boolean(editing.tableNumber))?true:undefined}><summary>Teléfono y mesa <span>Opcionales</span><ChevronDown size={16}/></summary><div><label>Teléfono<input name="phone" type="tel" maxLength={30} defaultValue={editing?.phone || ""} placeholder="Número de contacto" autoComplete="off"/></label><label>Número de mesa<input name="tableNumber" type="number" min={1} max={999999} step={1} defaultValue={editing?.tableNumber || ""} placeholder="Sin asignar" /></label></div></details>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button className={styles.primary} disabled={busy}>{busy?"Guardando…":<>{editing?<Check size={17}/>:<Plus size={18}/>} {editing?"Guardar cambios":"Crear pase"}</>}</button>
        {editing&&<button type="button" className={styles.secondary} disabled={busy} onClick={()=>{setEditing(null);setError('')}}>Cancelar edición</button>}
      </form>
      {lastSaved&&!editing&&<div className={styles.created}><Check size={18}/><div><strong>Pase listo para {lastSaved.displayName}</strong><p>Ya puedes enviárselo.</p><button type="button" className={styles.primary} onClick={()=>share(lastSaved)}><Share2 size={16}/> Compartir pase</button></div></div>}
    </section>
    <section className={styles.collection}>
      <header className={styles.collectionHeading}><div><h2>Tus pases <span>{guests.length}</span></h2><p>Busca un invitado para compartir o editar su pase.</p></div></header>
      {guests.length>0&&<label className={styles.search}><Search size={18}/><input aria-label="Buscar pases" placeholder="Buscar nombre, teléfono o mesa…" type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label>}
      <div ref={feedbackRef}>{notice&&<p className={styles.notice} role="status"><Check size={17}/>{notice}</p>}
      {copiedLink&&<div className={styles.link}><label>Enlace para enviar<input readOnly value={copiedLink} onFocus={event=>event.target.select()}/></label><button type="button" className={styles.textButton} onClick={()=>setCopiedLink('')}>Ocultar enlace</button></div>}
      {shareDraft&&<div className={styles.shareBox}><div className={styles.collectionHeading}><h3>Comparte la invitación</h3><button type="button" className={styles.textButton} onClick={()=>setShareDraft('')}>Cerrar</button></div><label className={styles.link}>Mensaje y enlace<textarea readOnly rows={6} value={shareDraft} onFocus={event=>event.target.select()}/></label><div className={styles.actions}><a className={styles.primary} href={`https://wa.me/?text=${encodeURIComponent(shareDraft)}`} target="_blank" rel="noreferrer"><Share2 size={16}/> Abrir WhatsApp</a><button type="button" className={styles.secondary} onClick={copyShareMessage}><LinkIcon size={16}/> Copiar mensaje</button></div></div>}
      </div>{!guests.length?<div className={styles.empty}><Ticket size={35} strokeWidth={1.3}/><h3>Tu primer pase empieza aquí</h3><p>Escribe un nombre y asigna sus lugares. Después podrás compartir el enlace.</p></div>:!visible.length?<div className={styles.empty}><Search size={28}/><h3>No encontramos ese pase</h3><p>Prueba con otro nombre o número de mesa.</p><button type="button" className={styles.secondary} onClick={()=>setSearch('')}>Ver todos los pases</button></div>:<><p className={styles.resultCount}>{search?`${visible.length} de ${guests.length} pases`:`${guests.length} ${guests.length===1?'pase listo':'pases listos'} para compartir`}</p><div className={styles.list}>{visible.map(guest=><article key={guest.id} className={styles.passCard}><div className={styles.passTop}><div className={styles.guestIdentity}><span className={styles.avatar} aria-hidden="true">{guest.displayName?.trim().charAt(0).toUpperCase()}</span><div><h3>{guest.displayName}</h3>{passSeatLabel(guest)&&<p>{passSeatLabel(guest)}</p>}{guest.tableNumber&&<span className={styles.tableBadge}>Mesa {guest.tableNumber}</span>}</div></div><span className={styles.seatBadge}><strong>{guest.allowedSeats}</strong>{guest.allowedSeats===1?'lugar':'lugares'}</span></div>
      <div className={styles.passActions}>{guest.passToken?<><button type="button" className={styles.primary} disabled={busy} onClick={()=>share(guest)}><Share2 size={16}/> Compartir</button><button type="button" className={styles.secondary} disabled={busy} onClick={()=>copy(guest)}><LinkIcon size={16}/> Copiar enlace</button><a className={styles.iconButton} href={path(guest.passToken)} target="_blank" rel="noreferrer" aria-label={`Ver pase de ${guest.displayName}`} title="Ver pase"><ExternalLink size={17}/></a></>:<button type="button" className={styles.primary} disabled={busy} onClick={()=>generate(guest)}><LinkIcon size={16}/> Generar enlace</button>}<button type="button" className={styles.iconButton} disabled={busy} onClick={()=>editGuest(guest)} aria-label={`Editar pase de ${guest.displayName}`} title="Editar pase"><Pencil size={17}/></button></div>
      <details className={styles.more}><summary>Más opciones</summary><button type="button" className={styles.deleteButton} disabled={busy} onClick={()=>remove(guest)}><Trash2 size={15}/> Eliminar pase</button></details></article>)}</div></>}
      <p className={styles.footnote}>{confirmationMode==="whatsapp"?"Las confirmaciones llegan por WhatsApp. Puedes registrarlas en el resumen del evento.":"Cada invitado confirma desde su enlace, hasta los lugares que le asignaste."}</p>
    </section></div></div>;
}
