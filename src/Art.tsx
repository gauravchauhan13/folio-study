export function FileGlyph({pdf}:{pdf:boolean}){
  return <svg width="32" height="37" viewBox="0 0 32 37" aria-hidden="true">
    <path d="M5 4a3 3 0 0 1 3-3h13l9 9v22q0 3-3 3H8q-3 0-3-3Z" fill={pdf?'#ffeded':'#ffeadb'}/>
    <path d="M21 1v7q0 2 2 2h7" fill={pdf?'#ff928e':'#ffaf77'}/>
    <rect y="15" width="27" height="15" rx="3.2" fill={pdf?'#ef5051':'#f47836'}/>
    <text x="13.5" y="25.6" fill="white" textAnchor="middle" fontWeight="750" fontSize="9">{pdf?'PDF':'PPT'}</text>
  </svg>
}
export function Spark(){
  return <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path fill="currentColor" d="M14 3Q16 15 27 17Q16 19 14 31Q12 19 1 17Q12 15 14 3M25 0Q26 6 32 7Q26 8 25 14Q24 8 18 7Q24 6 25 0"/></svg>
}
export function ToolArt({id}:{id:string}){
  return <svg className="art" viewBox="0 0 56 48" aria-hidden="true" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    {id==='summary'?<g transform="rotate(10 28 24)">
      <rect x="10" y="9" width="27" height="34" rx="4" fill="currentColor" opacity=".23" stroke="none"/>
      <rect x="16" y="4" width="27" height="34" rx="4" fill="var(--paper)"/>
      <path d="M22 13h12m-12 6h15m-15 6h11m-11 6h7"/>
    </g>:id==='cards'?<g>
      <rect x="5" y="10" width="30" height="30" rx="4" transform="rotate(-14 20 25)" fill="currentColor" opacity=".24"/>
      <rect x="15" y="7" width="33" height="30" rx="4" transform="rotate(12 31 22)" fill="var(--paper)"/>
      <path d="M33 14q0 6 6 9-6 0-9 6 0-6-6-9 6 0 9-6Z" fill="currentColor"/>
    </g>:id==='quiz'?<g transform="rotate(-8 28 24)">
      <rect x="12" y="7" width="30" height="36" rx="4" fill="currentColor" opacity=".23" stroke="none"/>
      <rect x="15" y="5" width="28" height="35" rx="4" fill="var(--paper)"/>
      <rect x="23" y="2" width="12" height="7" rx="2" fill="var(--paper)"/>
      <path d="m20 18 2.4 2.4 4-5M30 18h7m-17 10 2.4 2.4 4-5M30 28h7"/>
    </g>:<g transform="rotate(8 28 24)">
      <path d="M5 12q11-3 22 3 10-6 22-3v28q-11-3-22 2-10-5-22-2Z" fill="currentColor" opacity=".2" stroke="none"/>
      <path d="M7 8q10-3 20 3 10-6 20-3v27q-11-3-20 3-10-6-20-3Zm20 3v27" fill="var(--paper)"/>
      <path d="M13 16q4 0 8 2m-8 5q4 0 8 2m12-7q4-2 8-2m-8 9q4-2 8-2"/>
    </g>}
  </svg>
}

function Maps({cx,color,size,count}:{cx:number,color:string,size:number,count:number}){
  return <g transform={`translate(${cx-size*.42-(count-1)*4} ${68-size*.36}) skewY(-13)`}>
    {Array.from({length:count},(_,i)=><g key={i} transform={`translate(${8*(count-i-1)} ${-2*(count-i-1)})`}>
      <rect width={size*.84} height={size} rx="2" fill={color} stroke={color} strokeWidth="1.5"/>
      <rect width={size*.84} height={size} rx="2" fill="white" opacity={i===count-1?.43:.18}/>
      {i===count-1&&[1,2,3,4,5].map(k=><path key={k} d={`M0 ${size*k/6}h${size*.84}M${size*.84*k/6} 0v${size}`} stroke="white" opacity=".67"/>)}
      {i===count-1&&<path d={`M0 0h${size*.28}v${size/3}H0Z`} fill={color}/>}
    </g>)}
  </g>
}
export function Diagram(){
  const a=[31,55,79,103],b=[43,67,91],c=[55,79]
  return <svg className="diagram" viewBox="0 0 610 156" role="img" aria-label="An image passes through convolution filters, pooling, fully connected layers and an output classification.">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop stopColor="#89b3ff"/><stop offset=".65" stopColor="#fdd9c5"/></linearGradient>
      <clipPath id="photo"><rect x="17" y="26" width="80" height="80" rx="6"/></clipPath>
    </defs>
    <g clipPath="url(#photo)">
      <path fill="url(#sky)" d="M17 26h80v80H17z"/><circle fill="#fff4ce" cx="76" cy="46" r="9"/>
      <path fill="#8589ce" d="m10 81 34-32 17 15 16-7 24 23Z"/>
      <path fill="#555f9c" d="m13 81 24-11 17-21 32 25 13 2v20H13Z"/>
      <path fill="#fff" opacity=".9" d="m36 71 18-22 17 14-12-5 3 7-10-6-5 8-1-4Z"/>
      <path fill="#323e79" d="m55 83 44-22v44H18V75Z"/><path fill="#8fbbf6" d="M17 83h80v25H17z"/>
      <path fill="#5065ab" d="M17 82h80L67 88l-9 10Z"/><path stroke="#c7e7ff" d="M48 91h24m-10 5h7m-44-5h12m38 9h8"/>
      {[14,21,29,34,40,83,90,98].map((x,i)=><path key={i} transform={`translate(${x} ${[62,71,77,75,82,84,75,67][i]})`} fill="#193f56" d="M0 0l-6 16h3l-6 11H9L3 16h3Z"/>)}
      <path fill="#153552" d="M17 90l46 16H17Zm80-2-37 18h37Z"/>
    </g>
    {[117,245,362,493].map(x=><path key={x} d={`M${x-5} 66h22m-5-5 5 5-5 5`} stroke="#969baa" strokeWidth="1.6" fill="none" strokeLinecap="round"/>)}
    <Maps cx={190} size={78} color="#8770ee" count={3}/>
    <Maps cx={307} size={54} color="#589dea" count={3}/>
    {a.map(y=>b.map(z=><line key={y+'-'+z} x1="404" x2="440" y1={y} y2={z} stroke="#b5a4ef" strokeWidth="1.4"/>))}
    {b.map(y=>c.map(z=><line key={y+'-'+z} x1="440" x2="474" y1={y} y2={z} stroke="#b5a4ef" strokeWidth="1.4"/>))}
    {[a,b,c].map((col,i)=>col.map(y=><circle key={i+'-'+y} cx={[404,440,474][i]} cy={y} r="6.8" fill={['#9882f4','#8162ea','#684bdc'][i]}/>))}
    {[54,28,14].map((w,i)=><g key={w}><rect x="533" y={42+i*20} width="60" height="10" rx="3" fill="#e1e3ea"/><rect x="533" y={42+i*20} width={w} height="10" rx="3" fill={['#29b69c','#82d2c3','#afe6dc'][i]}/></g>)}
    {['Input image','Convolution','Pooling','Fully connected','Output'].map((t,i)=><text x={[57,190,307,439,563][i]} y="138" fontSize="13.7" fontWeight="550" key={t} fill="currentColor" textAnchor="middle">{t}</text>)}
  </svg>
}

