import {useState} from 'react'
import {ArrowUpRight,ArrowRight,BookOpen,Plus,Search,Layers3,FileText,Library,FolderOpen} from 'lucide-react'
import {motion} from 'motion/react'
import {Book,Source} from './data'

function Landscape(){
  return <svg className="landscape" viewBox="0 0 580 238" aria-hidden>
    <defs>
      <linearGradient id="hills" x2=".8" y2=".7"><stop stopColor="#aa9aee"/><stop offset="1" stopColor="#7459dc"/></linearGradient>
      <linearGradient id="sun" x2="0" y2="1"><stop stopColor="#ffba88"/><stop offset="1" stopColor="#ffe0b9"/></linearGradient>
    </defs>
    <circle cx="387" cy="100" r="66" fill="url(#sun)"/>
    <path fill="#fff" opacity=".68" d="M212 73q0-12 20-13 17-27 39-5 27-4 28 18Zm240 33q4-15 20-11 25-32 42 1 22 0 24 10Z"/>
    <path fill="#c1b1ff" d="M46 238Q188 110 277 134T439 112T608 80v158Z"/>
    <path fill="url(#hills)" d="M66 238Q180 126 311 162T600 121v117Z"/>
    <path fill="#533eae" d="M99 238Q190 178 288 191T504 183T610 139v99Z"/>
    <path d="M332 151q98 2 48 24t57 26q38 4-31 37H278q149-26 74-39-46-9 7-28 35-12-27-20" fill="#ffdcc3"/>
    {[120,148,177,216,472,490,544,568].map((x,i)=><path key={x} transform={'translate('+x+' '+(224-i%3*9)+') scale('+(i%3*.28+.7)+')'} fill="#342778" d="M-15 0 0-56 15 0H2v18h-4V0Z"/>)}
    <path d="M53 209Q203 113 211 122T273 104T338 67" fill="none" strokeDasharray="4 7" strokeLinecap="round" stroke="#7861cc" strokeWidth="2"/>
    <motion.g animate={{y:[0,-6,0]}} transition={{duration:4,repeat:Infinity,ease:'easeInOut'}}>
      <path d="m302 52 95-31-41 63-16-21Z" fill="white"/>
      <path d="m329 61 68-40-57 42-3 13Z" fill="#ae99ff"/>
      <path d="m337 76 3-13 7 8Z" fill="#7451db"/>
    </motion.g>
  </svg>
}

export function Dashboard({books,current,open,create}:{books:Book[],current:Book,open:(id:string)=>void,create:()=>void}){
  const [q,query]=useState('')
  const [semester,filter]=useState('')
  const [subject,setSubject]=useState('')
  const filtered=books.filter(b=>(!semester||b.semester===semester)&&(!subject||b.subject===subject)&&
    (b.name+' '+b.subject+' '+b.semester).toLowerCase().includes(q.toLowerCase()))
  const labels=(k:'subject'|'semester')=>[...new Set(books.map(b=>b[k]).filter(Boolean))]
  return <motion.div className="library-page" initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}>
    <div className="library-wrap">
      <div className="hero"><Landscape/>
        <div><small><BookOpen/> Continue studying</small><h1>{current.name}</h1>
          <p>{current.files} sources · {current.pages} pages & slides · {current.notes} saved items</p>
          <button className="primary" onClick={()=>open(current.id)}>Open notebook <ArrowRight/></button></div>
      </div>
      <div className="library-heading"><h2>My notebooks</h2><div className="space"/>
        <button className="primary" onClick={create}><Plus/> New notebook</button>
      </div>
      <div className="filters">
        <label><Search/><input type="search" value={q} onChange={e=>query(e.target.value)} placeholder="Find a notebook or subject"/></label>
        <select value={semester} aria-label="Filter by semester" onChange={e=>filter(e.target.value)}><option value="">All semesters</option>{labels('semester').map(v=><option key={v}>{v}</option>)}</select>
        <select value={subject} aria-label="Filter by subject" onChange={e=>setSubject(e.target.value)}><option value="">All subjects</option>{labels('subject').map(v=><option key={v}>{v}</option>)}</select>
      </div>
      <div className="book-grid">{filtered.sort((a,b)=>(b.updated||0)-(a.updated||0)).map(b=>
        <motion.button layout key={b.id} className="book-card" whileHover={{y:-3}} onClick={()=>open(b.id)}>
          <div><span className="book-symbol"><Library/></span><div className="space"/><ArrowUpRight/></div>
          <h3>{b.name}</h3><p>{[b.subject,b.semester].filter(Boolean).join(' · ')||(b.sample?'Example notebook':'Personal notebook')}</p>
          <div><Layers3/>{b.files} sources <FileText/>{b.notes} saved</div>
        </motion.button>)}
        {!filtered.length&&<p className="muted">No notebooks match those filters.</p>}
      </div>
    </div>
  </motion.div>
}

export function BookForm({book,submit}:{book?:Book,submit:(data:{name:string,subject:string,semester:string})=>void}){
  return <form className="editor" onSubmit={e=>{
    e.preventDefault()
    const f=new FormData(e.currentTarget)
    const read=(k:string)=>String(f.get(k)).trim()
    if(read('name'))submit({name:read('name'),subject:read('subject'),semester:read('semester')})
  }}>
    <label>Notebook name<input name="name" placeholder="Notebook name" defaultValue={book?.name} required maxLength={100} autoFocus/></label>
    <label>Subject<input name="subject" placeholder="e.g. Computer Science" defaultValue={book?.subject} maxLength={80}/></label>
    <label>Semester<input name="semester" placeholder="e.g. Semester 4" defaultValue={book?.semester} maxLength={50}/></label>
    <button className="primary">{book?'Save changes':'Create notebook'}</button>
  </form>
}

export function Units({sources,save}:{sources:Source[],save:(values:Record<string,string>)=>Promise<void>}){
  const [values,edit]=useState<Record<string,string>>(Object.fromEntries(sources.map(s=>[s.id,s.unit])))
  const [busy,set]=useState(false)
  return <form className="editor" onSubmit={async e=>{e.preventDefault();set(true);try{await save(values)}finally{set(false)}}}>
    <p className="muted">Give related files the same unit name to group them. Clear the name to ungroup.</p>
    <datalist id="units">{[...new Set(Object.values(values).filter(Boolean))].map(v=><option key={v} value={v}/>)}</datalist>
    {sources.map(s=><label key={s.id}>{s.name}<input list="units" maxLength={80} placeholder="e.g. Unit 1" value={values[s.id]} onChange={e=>edit({...values,[s.id]:e.target.value})}/></label>)}
    <button className="primary" disabled={busy}><FolderOpen/> Save units</button>
  </form>
}

