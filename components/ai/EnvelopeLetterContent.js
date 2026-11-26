'use client';
import {letterLines,letterLineStyle} from '@/lib/ai/envelope-letter-content';
export default function EnvelopeLetterContent({letter,title,subtitle,date}){
 const lines=letterLines(letter?.content,{title,subtitle,date});
 if(lines!==null)return <>{lines.map((line,index)=><div key={index} data-letter-role={line.role} style={letterLineStyle(line)}>{line.role==='initials'?line.text.split(/(&)/).map((part,i)=><span key={i} style={part==='&'?{color:'var(--letter-accent,#4B3E31)',font:'inherit'}:{font:'inherit'}}>{part}</span>):line.text}</div>)}</>;
 return <>{letter?.ornament&&letter.ornament!=='none'&&<span aria-hidden="true">{letter.ornament==='heart'?'♡':'✦'}</span>}<span>{subtitle}</span><h3>{title||'Tu celebración'}</h3>{date&&<p>{date}</p>}<small>{letter?.footerText??'Con mucho cariño'}</small></>;
}
