'use client';
import {useState} from 'react';
export default function FalVideoConnection(){
 const [busy,setBusy]=useState(false),[note,setNote]=useState(''),[error,setError]=useState('');
 async function check(){setBusy(true);setNote('');setError('');try{
  const response=await fetch('/api/admin/ai/video-connection',{method:'POST',cache:'no-store'});
  const data=await response.json().catch(()=>null);
  if(!response.ok)throw Error(data?.error||'No se pudo verificar fal.ai.');
  setNote(`Conexión verificada. Precio publicado: ${data.price.unitPrice} ${data.price.currency} por ${data.price.unit}. No se generó ningún video. Esta prueba no verifica el saldo disponible.`);
 }catch(error){setError(error.message)}finally{setBusy(false)}}
 return <details style={{marginBottom:24,padding:16,border:'1px solid currentColor',borderRadius:12}}><summary>Video del sobre · Configurar fal.ai</summary><p>Primera etapa: conectar el proveedor. La apertura actual se conserva; la generación de video aún no está activada.</p><p>Crea una clave en fal.ai y guárdala como FAL_KEY en el servidor de Momently. No la pegues en el prompt.</p><a href="https://fal.ai/dashboard/keys" target="_blank" rel="noopener noreferrer">Crear clave en fal.ai ↗</a>{' · '}<a href="https://fal.ai/dashboard/billing" target="_blank" rel="noopener noreferrer">Saldo y facturación ↗</a><p><button type="button" onClick={check} disabled={busy}>{busy?'Comprobando…':'Probar conexión sin generar video'}</button></p>{note&&<p role="status">{note}</p>}{error&&<p role="alert">{error}</p>}</details>;
}
