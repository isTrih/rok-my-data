import type { ReactNode } from "react";

const marks = {
  video: <><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9v6l5-3Z" fill="currentColor" strokeWidth="1.1"/></>,
  live: <><path d="M5.4 5.4a9.3 9.3 0 0 0 0 13.2m13.2 0a9.3 9.3 0 0 0 0-13.2M8.4 8.4a5 5 0 0 0 0 7.2m7.2 0a5 5 0 0 0 0-7.2"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/></>,
  rights: <path d="m3 9 4-5h10l4 5-9 11ZM3 9h18M9 9l3-5 3 5-3 11Z"/>,
  alert: <><path d="M12 2 22 12 12 22 2 12Z"/><path d="M12 7.5v5.2m0 3.3v.2" strokeWidth="2.4"/></>,
  scroll: <><path d="M6 17V5a2 2 0 0 0-4 0v2h4m-2-4h13a2 2 0 0 1 2 2v12M9 8h6m-6 4h4m-7 9a3 3 0 0 0 3-3v-1h13v1a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-1h3"/></>,
  user: <><circle cx="12" cy="8.2" r="3.4"/><path d="M5 19c.8-6.7 13.2-6.7 14 0M12 2 3 5v7c0 5 6 9 9 10 3-1 9-5 9-10V5Z"/></>,
  check: <><path d="M12 2 4 5v6c0 5 4 9 8 11 4-2 8-6 8-11V5Z"/><path d="m8.5 11.5 2.4 2.4 4.8-5"/></>,
  arrow: <path d="m15 5-7 7 7 7"/>,
} satisfies Record<string, ReactNode>;

export function Mark({ name }: { name: keyof typeof marks }) {
  return <svg className="samo-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{marks[name]}</svg>;
}

export function Landscape() {
  return <svg className="bill-landscape" viewBox="0 0 420 150" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <path id="pine" d="M0 0-3 8-1 7-5 14-2 13-7 21-1 19V24H1V19L7 21 2 13 5 14 1 7 3 8Z"/>
      <g id="spire">
        <path fill="#63837a" d="M-6 0V-30H6V0Z"/><path fill="#365e56" d="M-6 0V-30H0V0Z"/>
        <path fill="#b6aa78" d="M-8-29 0-49 8-29Z"/><path fill="#587367" d="M-8-29 0-49 0-29Z"/>
        <path d="M-6-26H6M0-48V-55" stroke="#dfbd79"/><path d="M0-55 10-53 0-50ZM2-22H4V-17H2ZM2-12H4V-7H2Z" fill="#f6d78b"/>
      </g>
    </defs>
    <g fill="#efd690">
      {[[22,37],[52,18],[88,34],[115,17],[151,40],[272,27],[319,42],[372,17],[400,49],[354,49]].map(([x,y],i) =>
        <path key={i} transform={'translate('+x+' '+y+') scale('+(i%3===0 ? 1 : .48)+')'} d="M0-4 1-1 3 0 1 1 0 4-1 1-3 0-1-1Z"/>)}
    </g>
    <path fill="#759684" opacity=".43" d="M0 57 17 75 38 58 51 71 65 52 85 79 92 76 124 108 144 104 173 130 245 126 289 98 302 106 337 71 343 78 370 40 382 56 389 51 420 83V150H0Z"/>
    <path fill="#d6cc98" opacity=".52" d="M36 61 39 57 51 71 41 67 39 69ZM53 69 65 52 85 79 71 68 67 69 64 61ZM343 78 370 40 382 56 389 51 404 67 388 57 386 63 379 61 370 48 365 61 362 59Z"/>
    <path fill="#416d63" d="m0 93 32-12 37 19 16-8 40 22 22-3 58 35 65-17 22-15 8 3 33-25 15 9 32-29 8 8 32-23v93H0Z"/>
    <g transform="translate(45 116)">
      <use href="#spire" transform="translate(-15 1) scale(.8)"/><use href="#spire" transform="translate(1 -4) scale(1.22)"/>
      <path d="M-22-12H20V0H-22Z" fill="#43635a"/><use href="#spire" transform="translate(15 3) scale(.72)"/>
      <path d="M-6 0V-19L1-27 8-19V0Z" fill="#739082"/><path d="M-1-13H2V-8H-1Z" fill="#ffde92"/>
    </g>
    <path d="M0 104 17 109 46 100 77 110 95 122 134 128 171 146 215 148 288 137 330 124 359 110 420 92V150H0Z" fill="#244e45"/>
    <g fill="#103c35">
      {[0,9,18,27,39,48,63,72,78,89,98,107,116,307,316,328,341,352,362,373,380,390,398,412,420].map((x,i)=>{
        const edge = Math.min(x,420-x);
        return <use key={x} href="#pine" transform={'translate('+x+' '+(76+edge*.44+(i%3)*5)+') scale('+(1.9-edge/120)+')'}/>;
      })}
      <path d="M0 102 45 120 83 132 140 138 226 150 316 136 375 121 420 106V150H0Z"/>
    </g>
    <path d="M0 118Q46 147 186 150M420 118Q374 147 234 150" fill="none" stroke="#dab779" opacity=".65"/>
  </svg>;
}

export function Laurel() {
  return <svg className="bill-laurel" viewBox="0 0 36 56" fill="currentColor" aria-hidden="true">
    <path d="M20 6Q-5 31 33 53" stroke="currentColor" strokeWidth="1.3" fill="none"/>
    {[[15,14,39],[11,22,6],[10,30,-24],[13,38,-52],[19,45,-70],[26,50,-89]].map(([x,y,a],i) =>
      <g key={i} transform={'translate('+x+' '+y+') rotate('+a+')'}><path d="M0 0Q-6-4-3-12Q2-7 0 0"/>{i>0 && <path d="M1 0Q1-7 8-9Q7-2 1 0"/>}</g>)}
  </svg>;
}
