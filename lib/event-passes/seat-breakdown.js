import {z} from 'zod';
export const seatBreakdownSchema=z.object({adults:z.number().int().min(1).max(20),children:z.number().int().min(0).max(20)}).strict().refine(v=>v.adults+v.children>=1&&v.adults+v.children<=20);
export function passSeatBreakdown(pass){const p=seatBreakdownSchema.safeParse(pass?.seatBreakdown);return p.success&&p.data.adults+p.data.children===pass.allowedSeats?p.data:null}
export function passSeatLabel(pass){const counts=passSeatBreakdown(pass);return counts?`${counts.adults} ${counts.adults===1?'adulto':'adultos'} y ${counts.children} ${counts.children===1?'menor':'menores'}`:''}
