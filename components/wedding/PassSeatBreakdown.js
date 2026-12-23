import {passSeatLabel} from '@/lib/event-passes/seat-breakdown';
export function PassSeatBreakdown({pass}){const label=passSeatLabel(pass);return label?<p data-pass-seat-breakdown>Lugares reservados: {label}.</p>:null}
