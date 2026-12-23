"use client";
import {useState} from 'react';
import {passSeatBreakdown} from '@/lib/event-passes/seat-breakdown';
export function PassSeatFields({guest,whatsapp=false}){
 const previous=passSeatBreakdown(guest),[split,setSplit]=useState(Boolean(previous)),[adults,setAdults]=useState(previous?.adults??guest?.allowedSeats??1),[children,setChildren]=useState(previous?.children??0);
 return <><label><input type="checkbox" name="splitSeats" checked={split} onChange={e=>setSplit(e.target.checked)}/>Separar lugares para adultos y menores</label>{split?<><div className="form__two"><label>Adultos<input name="adultSeats" type="number" min={1} max={20} required value={adults} onChange={e=>setAdults(e.target.value)}/></label><label>Menores<input name="childSeats" type="number" min={0} max={20} required value={children} onChange={e=>setChildren(e.target.value)}/></label></div><label>Lugares asignados, en total<input name="allowedSeats" type="number" min={1} max={20} readOnly value={Number(adults)+Number(children)}/></label><small>Incluye a la persona titular. La suma debe ser de 1 a 20 lugares.</small></>:<label>{whatsapp?'Número de invitados por pase, en total':'Lugares asignados, en total'}<input name="allowedSeats" type="number" min={1} max={20} required defaultValue={guest?.allowedSeats||1}/></label>}</>;
}
