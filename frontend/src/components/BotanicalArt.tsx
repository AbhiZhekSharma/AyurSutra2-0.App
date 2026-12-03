import { useId } from 'react';

/** Original, locally bundled botanical illustration. */
export default function BotanicalArt({ className = '' }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  return <svg className={`botanical-art ${className}`} viewBox="0 0 520 580" fill="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={id+'leaf'} x1="0" y1="0" x2="140" y2="160" gradientUnits="userSpaceOnUse"><stop stopColor="#98BE83"/><stop offset="1" stopColor="#285E4D"/></linearGradient>
      <linearGradient id={id+'pot'} x1="195" y1="430" x2="310" y2="555" gradientUnits="userSpaceOnUse"><stop stopColor="#E4C8A2"/><stop offset="1" stopColor="#A97B50"/></linearGradient>
    </defs>
    <circle cx="267" cy="270" r="208" fill="#E1E9DB"/><circle cx="267" cy="270" r="227" stroke="#9FB6A0" strokeOpacity=".35"/><circle cx="267" cy="270" r="177" stroke="white" strokeOpacity=".65"/>
    <ellipse cx="260" cy="548" rx="124" ry="13" fill="#284D37" fillOpacity=".10"/>
    <g stroke="#416951" strokeWidth="3" strokeLinecap="round"><path d="M254 464C260 350 244 234 294 92"/><path d="M260 469C218 349 164 274 119 201"/><path d="M259 462C316 348 355 264 401 207"/><path d="M264 467C289 363 287 243 343 169"/></g>
    {[[284,137,-28,1],[267,198,146,.85],[262,259,-40,.95],[255,319,151,.8],[130,217,-75,.9],[175,284,112,.9],[204,338,-67,.72],[387,226,23,.95],[349,290,194,.83],[318,355,27,.7],[335,195,-10,.65],[306,263,154,.67],[287,332,-13,.63]].map(([x,y,angle,scale], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`}><path d="M0 0C-24-30-32-82 7-116C45-78 36-32 0 0Z" fill={'url(#'+id+'leaf)'}/><path d="M1-4L7-105M5-41L-12-65M6-66L21-84" stroke="#D4E4C9" strokeOpacity=".6" strokeWidth="1.2"/></g>)}
    <path d="M202 446H318L303 528C300 548 220 548 217 528L202 446Z" fill={'url(#'+id+'pot)'}/><ellipse cx="260" cy="446" rx="58" ry="11" fill="#C1A07B"/><ellipse cx="260" cy="445" rx="49" ry="7" fill="#66513C"/><path d="M229 468L235 523M246 470L248 528M266 470V529" stroke="#F5E3CC" strokeOpacity=".4" strokeWidth="2"/><circle cx="416" cy="141" r="5" fill="#C6A45F"/>
  </svg>;
}

