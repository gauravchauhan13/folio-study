import React,{useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {Plus,ChevronDown,ChevronRight,Check,Copy,Search,X,Settings2,BookOpen,Trash2,LoaderCircle,
  Library,MessageSquareText,Maximize2,Minimize2,History,ArrowUp,Layers,FileText,
  PenLine,Bookmark,CheckCheck,Moon,Sun,UploadCloud,HardDrive,Ellipsis,SquarePen,Download,ArrowLeft,
  WandSparkles,StickyNote,BookMarked,BookmarkCheck} from 'lucide-react'
import '@fontsource-variable/inter'
import './style.css'
import './upgrade.css'
import {Revision} from './Revision'
import {addCards,fromEntry} from './revisionData'
import {CalendarCheck2} from 'lucide-react'
import {Dashboard,BookForm,Units} from './Library'
import {Rich,Formula,MindMap,Exports} from './Content'
import {motion,MotionConfig} from 'motion/react'
import {FolderOpen,GraduationCap,Network,Sigma,LayoutGrid,FolderCog,MessagesSquare} from 'lucide-react'
import {FileGlyph,Spark,ToolArt,Diagram} from './Art'
import {Viewer} from './Viewer'
import {Practice} from './Study'
import {api,pageName,plain,Book,Entry,Source,Part,Ref,Notebook} from './data'

const tools=[['summary','Summary'],['cards','Flashcards'],['quiz','Quiz'],['guide','Study guide'],['map','Mind map'],['formulas','Formula sheet']]
type Modal = {title:string,content:React.ReactNode,wide?:boolean}
function Dialog({modal,close,back}:{modal:Modal,close:()=>void,back?:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{const el=dialog.current!;el.showModal();return ()=>{el.close()}},[])
  return <dialog className={modal.wide?'wide':''} ref={dialog} onCancel={close} onClick={e=>{if(e.target===dialog.current)close()}}>
    <div className="dialog-box"><header>{back&&<button className="icon" onClick={back} title="Back"><ArrowLeft/></button>}
    <h2>{modal.title}</h2><button className="icon" onClick={close} title="Close"><X/></button></header>
    <div className="dialog-body">{modal.content}</div></div></dialog>
}

function Editor({title='',body,submit,label}:{title?:string,body?:string,submit:(title:string,text:string)=>void,label:string}){
  return <form className="editor" onSubmit={e=>{
    e.preventDefault()
    const f=new FormData(e.currentTarget)
    const name=String(f.get('title')).trim()
    if(name)submit(name,String(f.get('text')||''))
  }}>
    <input name="title" placeholder={body===undefined?'Notebook name':'Note title'} defaultValue={title} autoFocus maxLength={body===undefined?100:160} required/>
    {body!==undefined&&<textarea placeholder="Write your note…" name="text" defaultValue={body} maxLength={80000} rows={10}/>}
    <button className="primary">{label}</button>
  </form>
}

function App(){
  const [books,setBooks]=useState<Book[]>([])
  const [book,setBook]=useState<Notebook>()
  const [revising,revise]=useState(location.hash==='#revision')
  function openRevision(){
    close();openMenu('');home(false);revise(true);location.hash='revision'
  }
  const [library,home]=useState(location.hash==='#library')
  const [modelInfo,models]=useState({ai:false,models:[] as string[],model:'',rerank:false})
  const [marks,exam]=useState(0)
  const [folded,fold]=useState<string[]>([])
  function navigate(dashboard:boolean){
    location.hash=dashboard?'library':'study'
    revise(false);home(dashboard);openMenu('')
  }
  useEffect(()=>{
    const route=()=>{home(location.hash==='#library');revise(location.hash==='#revision');close()}
    window.addEventListener('hashchange',route)
    return ()=>window.removeEventListener('hashchange',route)
  },[])
  const [selected,setSelected]=useState<string[]>([])
  const [mobile,tab]=useState('Chat')
  const [focused,focus]=useState(false)
  const [question,ask]=useState('')
  const [busy,wait]=useState('')
  const [pending,prompt]=useState('')
  const [files,uploading]=useState<string[]>([])
  const [menu,openMenu]=useState('')
  const [dialogs,setDialogs]=useState<Modal[]>([])
  const [notice,notify]=useState('')
  const [dark,toggle]=useState(localStorage.theme==='dark')
  const input=useRef<HTMLInputElement>(null)
  const textarea=useRef<HTMLTextAreaElement>(null)
  const scroller=useRef<HTMLDivElement>(null)
  const timer=useRef<number>(0)
  const modal=dialogs.at(-1)
  const sources=book?.sources||[],entries=book?.entries||[]
  const chats=entries.filter(e=>e.kind==='chat')
  const notes=entries.filter(e=>e.kind!=='chat').reverse()
  const base='/books/'+book?.id
  const gaps=()=>sources.filter(s=>selected.includes(s.id)).reduce((sum,s)=>sum+s.gaps.length,0)
  const work=!!busy||files.length>0
  function toast(s:string){
    notify(s);clearTimeout(timer.current);timer.current=window.setTimeout(()=>notify(''),5000)
  }
  function error(e:Error){toast(e.message)}
  function close(){setDialogs([])}
  function show(title:string,content:React.ReactNode,wide=false,stack=false){
    openMenu('');setDialogs(old=>[...(stack?old:[]),{title,content,wide}])
  }
  function scrollEnd(){requestAnimationFrame(()=>{const s=scroller.current;if(s)s.scrollTop=s.scrollHeight})}
  async function load(id?:string,added?:string[]){
    const result=await api<{books:Book[]}&typeof modelInfo>('/books')
    setBooks(result.books);models(result)
    const target=result.books.find(b=>b.id===(id||localStorage.lastBook))||result.books[0]
    const current=await api<Notebook>('/books/'+target.id)
    const ids=current.sources.map(s=>s.id)
    const saved=localStorage.getItem('scope-'+current.id)
    const scope=saved?JSON.parse(saved) as string[]:ids
    const chosen=ids.filter(id=>scope.includes(id)||added?.includes(id))
    localStorage.setItem('scope-'+current.id,JSON.stringify(chosen))
    setSelected(chosen);setBook(current);localStorage.lastBook=target.id
    if(current.id!==book?.id){
      tab('Chat');ask('');focus(false);fold([]);exam(0)
      if(current.entries.filter(x=>x.kind==='chat').length>1)scrollEnd()
    }
    openMenu('')
  }
  useEffect(()=>{load().catch(error)},[])
  useEffect(()=>{
    document.documentElement.dataset.theme=dark?'dark':'light'
    localStorage.theme=dark?'dark':'light'
  },[dark])
  useEffect(()=>{
    function dismiss(e:Event){if(!(e.target as Element).closest('.menu-root'))openMenu('')}
    function escape(e:KeyboardEvent){if(e.key==='Escape')openMenu('')}
    document.addEventListener('click',dismiss);document.addEventListener('keydown',escape)
    return ()=>{document.removeEventListener('click',dismiss);document.removeEventListener('keydown',escape)}
  },[])
  function choose(ids:string[]){
    setSelected(ids);localStorage.setItem('scope-'+book!.id,JSON.stringify(ids))
  }
  function rename(create=false){
    show(create?'New notebook':'Notebook details',<BookForm book={create?undefined:book}
      submit={async details=>{
        close()
        try{const res=await api<Book>(create?'/books':base,details,create?'POST':'PATCH')
          await load(create?res.id:book?.id);if(create)navigate(false)}catch(e){error(e as Error)}
      }}/>)
  }
  function confirmDelete(path:string,name:string,message:string){
    show('Delete '+name+'?',<><p>{message}</p><div className="actions">
      <button className="secondary" onClick={close}>Cancel</button><button className="danger" onClick={async()=>{
        close();try{await api(path,undefined,'DELETE');await load()}catch(e){error(e as Error)}
      }}>Delete</button></div></>)
  }
  function units(){
    show('Organize units',<Units sources={sources} save={async values=>{
      try{
        for(const s of sources)if(s.unit!==values[s.id])await api('/sources/'+s.id,{unit:values[s.id]},'PATCH')
        await load();fold([]);close()
      }catch(e){error(e as Error)}
    }}/>)
  }
  function settings(){
    show('Notebook settings',<div className="settings">
      <h3>{book?.name} {book?.sample?<small>Example notebook</small>:null}</h3>
      <p>Stored locally on this device. {book?.sample?'This notebook contains original example files and an illustrated sample chat. Create a new notebook for your own material.':''}</p>
      <button className="secondary" disabled={work} onClick={()=>rename()}><PenLine/> Edit notebook details</button>
      <h3><HardDrive/> On-device study tools</h3>
      <p>MiniLM semantic search {modelInfo.rerank?'· Neural reranking enabled':''}. Check important claims against the cited slides.</p>
      <label>Answer model <select aria-label="Answer model" disabled={work} defaultValue={modelInfo.model} onChange={async e=>{
        const name=e.target.value
        close();wait('model')
        try{await api('/model',{name},'PUT');await load();toast('Using '+name)}catch(e){error(e as Error)}finally{wait('')}
      }}>{modelInfo.models.map(name=><option value={name} key={name}>{name==='qwen.gguf'?'Qwen 2.5 · 1.5B':name}</option>)}</select></label>
      <p>To use a larger local model, put a compatible instruction-tuned GGUF file in the project’s .models folder and refresh Folio.</p>
      <button className="delete-link" disabled={work} onClick={()=>confirmDelete(base,'notebook','All files, chats and notes in this notebook will be permanently deleted.')}><Trash2/> Delete notebook</button>
    </div>)
  }
  function addSources(){
    show('Add sources',<><button className="drop" onClick={()=>input.current?.click()} onDragOver={e=>e.preventDefault()}
      onDrop={e=>{e.preventDefault();upload(Array.from(e.dataTransfer.files))}}>
      <UploadCloud/><b>Drop files here or click to browse</b>
      <span>PPTX, PPT or PDF · Up to 50 MB each</span></button>
      <p className="muted">Up to 300 pages per file. Your files are processed on this device. Legacy PPT support may be limited.</p></>)
  }
  async function upload(list:File[]){
    if(!list.length||work)return
    close();tab('Sources')
    const added:string[]=[],failures:string[]=[]
    for(const [i,f] of list.entries()){
      uploading(list.slice(i).map(f=>f.name))
      const fd=new FormData();fd.append('file',f)
      try{const {id}=await api<{id:string}>(base+'/sources',fd);added.push(id)}
      catch(e){failures.push(f.name+' — '+(e as Error).message)}
    }
    uploading([])
    try{await load(book?.id,added)}catch(e){error(e as Error)}
    if(failures.length)show('Import issue',<div className="reading">{failures.join('\n\n')}</div>)
    else toast(added.length===1?'Source ready':added.length+' sources ready')
  }
  function view(ref:Ref){
    const source=sources.find(x=>x.id===ref.source)
    if(source)show(source.name,<Viewer source={source} location={ref}/>,true,true)
  }
  function citation(part:Part,num?:number){
    const r=part.ref,s=sources.find(x=>x.id===r?.source)
    if(!s||!r)return null
    const label=s.name+' · '+pageName(s)+' '+r.n+(r.field==='notes'?' · Notes':'')
    return <button className={num?'cite':'cite-long'} title={label} aria-label={label} onClick={()=>view({...r,quote:r.quote||part.text})}>{num||label}</button>
  }
  function parts(e:Entry,printing=false){
    const demo=e.mode==='Illustrated example'
    return <div className={'parts '+(demo?'demo':'')}>{e.parts.map((p,i)=><React.Fragment key={i}>
      <div className={'part '+(demo&&i?'step':'')}>
        {demo&&i>0&&<span className="bullet"/>}
        <div>{p.heading&&<b>{p.heading}{demo?'. ':' '}</b>}{p.formula?<Formula part={p}/>:demo?p.text:<Rich text={p.text} inline={e.kind!=='note'||!!p.ref}/>}{p.ref&&'\u00a0'}{citation(p,i+1)}{printing&&<span className="print-ref">{citation(p)}</span>}</div>
      </div>
      {demo&&i===0&&<button className="figure" aria-label="Enlarge CNN diagram" onClick={()=>show('How a CNN works',<Diagram/>,true,true)}><Diagram/><Maximize2/></button>}
    </React.Fragment>)}</div>
  }
  function noteEditor(e?:Entry){
    show(e?'Edit note':'New note',<Editor title={e?.title} body={e?.parts[0]?.text||''} label="Save note" submit={async(title,text)=>{
      close();try{await api(base+'/notes',{title,text,entry:e?.id});await load();toast('Note saved')}catch(e){error(e as Error)}
    }}/>)
  }
  async function schedule(e:Entry){
    try{
      const {added}=await addCards(book!.id,fromEntry(e))
      openRevision()
      toast(added?added+' cards added to revision':'Already in your revision deck')
    }catch(e){error(e as Error)}
  }
  function openEntry(e:Entry){
    const editable=e.kind==='note'&&!e.mode
    const practice=['cards','quiz'].includes(e.kind)
    const current=sources.filter(s=>e.scope.includes(s.id))
    const unreadable=current.reduce((n,s)=>n+s.gaps.length,0)
    show(e.title,<>
      {e.mode&&<div className="meta">{e.mode} · {e.scope.length} source{e.scope.length!==1?'s':''}
        {unreadable>0&&' · '+unreadable+' pages without text'}</div>}
      {practice?<Practice item={e} source={citation}/>:e.kind==='map'?<><MindMap entry={e} source={citation}/><div className="print-ref">{parts(e,true)}</div></>:parts(e,true)}
      {practice?<button className="secondary add-revision" onClick={()=>schedule(e)}><CalendarCheck2/>Add set to revision</button>:<Exports entry={e} sources={sources}/>}
      <div className="actions">
        <button className="icon" title="Delete" onClick={()=>confirmDelete('/entries/'+e.id,'item','This will permanently delete this item.')}><Trash2/></button>
        <div className="space"/>
        {!practice&&<button className="secondary" onClick={()=>copy(e)}><Copy/> Copy</button>}
        {editable&&<button className="primary" onClick={()=>noteEditor(e)}><PenLine/> Edit</button>}
      </div></>,e.kind==="map"||e.kind==="formulas")
  }
  function copy(e:Entry){navigator.clipboard.writeText(plain(e,sources)).then(()=>toast('Copied with sources')).catch(error)}
  async function save(e:Entry){
    try{await api(base+'/notes',{title:e.title.slice(0,160),entry:e.id});await load();toast('Saved to notes')}catch(e){error(e as Error)}
  }
  async function study(action:string,q=''){
    if(!selected.length||work)return
    if(action==='chat'){
      if(!q.trim())return
      ask('');prompt(q);scrollEnd()
    }
    wait(action)
    try{
      const e=await api<Entry>(base+'/study/'+action,{question:q,sources:selected,marks:action==='chat'?marks:0})
      await load()
      if(action==='chat')scrollEnd()
      else openEntry(e)
    }catch(e){error(e as Error);if(action==='chat')ask(q)}
    finally{wait('');prompt('')}
  }
  function search(){
    show('Search sources',<SearchBox run={q=>api<Part[]>(base+'/study/search',{question:q,sources:selected})} cite={citation}/>)
  }
  if(!book)return <div className="loading">{notice||<><LoaderCircle className="spin"/> Opening Folio…</>}</div>
  const groups=[...new Set(sources.map(s=>s.unit))]
  const all=selected.length===sources.length&&!!selected.length
  const count=selected.length+' source'+(selected.length===1?'':'s')
  const menuToggle=(id:string)=>openMenu(menu===id?'':id)
  return <div className="app">
    <input type="file" hidden multiple accept=".ppt,.pptx,.pdf" ref={input} onChange={e=>{upload(Array.from(e.target.files||[]));e.target.value=''}}/>
    <header className="top">
      <button className="brand" title="Notebook dashboard" disabled={work} onClick={()=>navigate(true)}><img src="/folio.svg" alt=""/>Folio</button><i/>
      <button className="library-link" disabled={work} onClick={()=>navigate(true)} title="Library"><LayoutGrid/><span>Library</span></button>
      {!library&&<ChevronRight className="crumb"/>}
      {!library&&<div className="menu-root switcher">
        <button disabled={work} onClick={()=>menuToggle('books')} className="book-name"><span>{book.name}</span><ChevronDown/></button>
        {menu==='books'&&<div className="menu notebooks">
          <strong>Notebooks</strong>
          {books.map(b=><button key={b.id} onClick={()=>load(b.id).catch(error)}><BookOpen/><span>{b.name}</span>{b.id===book.id&&<Check/>}</button>)}
          <button className="new-book" onClick={()=>rename(true)}><Plus/>New notebook</button>
        </div>}
      </div>}
      <div className="space"/>
      {!revising&&<button className="rev-nav" disabled={work} title="Daily revision" onClick={openRevision}><CalendarCheck2/><span>Revision</span></button>}
      <div className="saved"><CheckCheck/>{work?'Working…':'Saved locally'}</div>
      <button className="icon" onClick={()=>toggle(!dark)} title={dark?'Light mode':'Dark mode'}>{dark?<Sun/>:<Moon/>}</button>
      <button className="icon" onClick={settings} title="Notebook settings"><Settings2/></button>
      <button className="avatar" title="Your notebooks" onClick={()=>show('Your notebooks',<div className="list">{books.map(b=><button key={b.id} onClick={()=>{close();load(b.id).catch(error)}}><BookOpen/>{b.name}{b.sample?' · Example':''}</button>)}<button onClick={()=>rename(true)}><Plus/>New notebook</button></div>)} disabled={work}>S</button>
    </header>
    {revising?<Revision key={book.id} book={book} selected={selected} view={view} back={()=>navigate(false)} notice={toast}/>:library?<Dashboard books={books} current={books.find(b=>b.id===book.id)!} open={id=>{load(id).then(()=>navigate(false)).catch(error)}} create={()=>rename(true)}/>:<>
    <nav>{['Sources','Chat','Studio'].map(x=><button key={x} onClick={()=>tab(x)} className={mobile===x?'active':''}>{x}</button>)}</nav>
    <main className={focused?'focused':''}>
      <section className={'panel sources '+(mobile==='Sources'?'visible':'')} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();upload(Array.from(e.dataTransfer.files))}}>
        <header><Library/><h2>Sources</h2>
          <button className="icon" onClick={units} disabled={!sources.length||work} title="Organize units"><FolderCog/></button>
          <button className="icon" title="Search selected sources" disabled={!selected.length} onClick={search}><Search/></button>
        </header>
        <button className="add" onClick={addSources} disabled={work}><Plus/>Add sources</button>
        <div className="source-list">
          {files.length>0&&<p className="indexing"><LoaderCircle className="spin"/> Indexing {files[0]} {files.length>1?' +'+(files.length-1):''}</p>}
          {sources.length===0?<div className="empty">Add your first PowerPoint or PDF to get started.</div>:<>
            <label className="all">Select all sources<input type="checkbox" disabled={work} checked={all} ref={el=>{if(el)el.indeterminate=!all&&selected.length>0}} onChange={()=>choose(all?[]:sources.map(s=>s.id))}/></label>
            {groups.map(unit=>{
              const group=sources.filter(s=>s.unit===unit)
              const checked=group.every(s=>selected.includes(s.id))
              const hidden=folded.includes(unit)
              return <div key={unit}>
              {(unit||groups.length>1)&&<div className="unit-head">
                <button aria-expanded={!hidden} onClick={()=>fold(hidden?folded.filter(u=>u!==unit):[...folded,unit])}><ChevronRight/><FolderOpen/><span>{unit||'Other sources'}</span></button>
                <input type="checkbox" aria-label={'Select unit '+unit} checked={checked} disabled={work} onChange={()=>choose(sources.filter(s=>s.unit===unit?!checked:selected.includes(s.id)).map(s=>s.id))}/>
              </div>}
              {!hidden&&group.map(s=><div key={s.id} className="source-row">
              <button className="source" onClick={()=>view({source:s.id,n:1,field:'text'})}>
                <FileGlyph pdf={s.preview==='pdf'}/><span title={s.name}><b>{s.name}</b><small>{s.count} {pageName(s).toLowerCase()}{s.count!==1?'s':''}{s.gaps.length>0?' · '+s.gaps.length+' unreadable':''}</small></span></button>
              <div className="menu-root">
                <button className="icon more" title={'Options for '+s.name} onClick={()=>menuToggle(s.id)}><Ellipsis/></button>
                {menu===s.id&&<div className="menu source-menu"><a href={'/api/sources/'+s.id+'/original'} download><Download/>Download</a>
                <button disabled={work} onClick={()=>confirmDelete('/sources/'+s.id,'source',s.name+' and all answers, study materials and revision cards using this source will be deleted.')}><Trash2/>Delete source</button></div>}
              </div>
              <input type="checkbox" disabled={work} checked={selected.includes(s.id)} aria-label={'Include '+s.name} onChange={()=>choose(selected.includes(s.id)?selected.filter(x=>x!==s.id):[...selected,s.id])}/>
            </div>)}
              </div>
            })}
          </>}
        </div>
      </section>
      <section className={'panel chat '+(mobile==='Chat'?'visible':'')}>
        <header><MessageSquareText/><h2>Chat</h2>
          <button className="icon" title="Chat history" onClick={()=>show('Chat history',<div className="list">
            {chats.length?chats.slice().reverse().map(e=><button key={e.id} onClick={()=>openEntry(e)}><MessageSquareText/><span>{e.title}</span><ChevronRight/></button>):'No questions yet.'}
          </div>)}><History/></button>
          <button className="icon expand" title={focused?'Exit focus mode':'Focus mode'} onClick={()=>focus(!focused)}>{focused?<Minimize2/>:<Maximize2/>}</button>
        </header>
        <div className="scroll" ref={scroller}>
          {!chats.length&&!pending&&<div className="welcome"><Spark/><h2>{selected.length?'What are you studying?':'Start with your sources'}</h2>
            <p>{selected.length?'Ask a question or create a summary from your selected sources.':'Add or select a presentation or PDF to begin.'}</p>
            {selected.length?<button className="secondary" onClick={()=>study('chat','Summarize my selected sources')}>Summarize my selected sources</button>:<button className="primary" disabled={work} onClick={sources.length?()=>tab('Sources'):addSources}>{sources.length?'Select sources':'Add sources'}</button>}
          </div>}
          {chats.map(e=>{
            const saved=notes.some(n=>n.mode==='Saved answer'&&n.title===e.title.slice(0,160))
            return <motion.article key={e.id} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
              <div className="question">{e.title}</div>
              <div className="byline"><Spark/>Folio AI
                <small>{e.mode}</small>
              </div>
              {parts(e)}
              <div className="answer-actions">
                <button className="icon" title="Copy answer" onClick={()=>copy(e)}><Copy/></button>
                <button className="save" disabled={saved} onClick={()=>save(e)}>{saved?<BookmarkCheck/>:<Bookmark/>}{saved?'Saved':'Save to notes'}</button>
                <button className="icon" title="Export answer" onClick={()=>openEntry(e)}><Download/></button>
                <div className="space"/>
                <button className="icon" onClick={()=>confirmDelete('/entries/'+e.id,'answer','This question and answer will be deleted from history.')} title="Delete answer"><Trash2/></button>
              </div>
            </motion.article>
          })}
          {pending&&<article><div className="question">{pending}</div><div className="byline"><LoaderCircle className="spin"/>Reviewing your sources…</div></article>}
        </div>
        <div className="composer-wrap">
          {gaps()>0&&<p className="warning">{gaps()} pages without readable text excluded.</p>}
          <form className="composer" onSubmit={e=>{e.preventDefault();study('chat',question)}}>
            <textarea aria-label="Ask a question" rows={1} ref={textarea} maxLength={1200} value={question} placeholder={selected.length?(marks?'Enter a '+marks+'-mark exam question…':'Ask about your sources…'):'Select sources to ask a question'} disabled={!selected.length}
              onChange={e=>ask(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();study('chat',question)}}}/>
            <div><button type="button" className="scope" onClick={()=>{tab('Sources');focus(false);show('Selected sources',<div className="list">{sources.filter(s=>selected.includes(s.id)).map(s=><button key={s.id} onClick={()=>view({source:s.id,n:1,field:'text'})}><FileText/>{s.name}</button>)}<p className="muted">Use the checkboxes in Sources to change the selection.</p></div>)}}><Layers/>{count}</button>
              <label className={'exam-selector '+(marks?'on':'')}>{marks?<GraduationCap/>:<MessagesSquare/>}
                <select aria-label="Answer style" value={marks} disabled={work} onChange={e=>exam(+e.target.value)}>
                  <option value={0}>Chat</option>
                  {[2,5,10,15].map(n=><option value={n} key={n}>Exam · {n} marks</option>)}
                </select>
              </label>
              <div className="space"/>
              <button title="Send question" className="send" disabled={!question.trim()||!selected.length||work}><ArrowUp/></button>
            </div>
          </form>
          <small className="disclaimer">Folio can make mistakes. Check important information.</small>
        </div>
      </section>
      <section className={'panel studio '+(mobile==='Studio'?'visible':'')}>
        <header><WandSparkles/><h2>Studio</h2></header>
        <div className="studio-scroll">
          <button className="revision-strip" disabled={work} onClick={openRevision}><CalendarCheck2/><span>Daily revision<small>Spaced repetition</small></span><ChevronRight/></button>
          <div className="tools">{tools.map(([id,name])=><motion.button whileHover={{y:-2}} whileTap={{scale:.97}} key={id} disabled={!selected.length||work} className={id} onClick={()=>study(id)}>
            {busy===id?<LoaderCircle className="spin art"/>:id==='map'?<Network className="art"/>:id==='formulas'?<Sigma className="art"/>:<ToolArt id={id}/>}<span>{busy===id?'Creating…':name}</span>
          </motion.button>)}</div>
          <div className="notes-head"><h3>Notes</h3><button className="icon" title="New note" onClick={()=>noteEditor()}><Plus/></button></div>
          {!notes.length&&<div className="empty">Save answers, create notes or generate study materials here.</div>}
          {notes.map(e=><button key={e.id} className="note" onClick={()=>openEntry(e)}>
            <span className="note-icon">{e.kind==='note'?<StickyNote/>:<BookMarked/>}</span>
            <span><b>{e.title}</b><small>{new Date(e.created*1000).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}</small></span>
            <ChevronRight/></button>)}
        </div>
        <button className="add-note" onClick={()=>noteEditor()}><SquarePen/>Add note</button>
      </section>
    </main></>}
    {modal&&<Dialog key={dialogs.length+modal.title} modal={modal} close={close} back={dialogs.length>1?()=>setDialogs(prev=>prev.slice(0,-1)):undefined}/>}
    {notice&&<div role="status" className="toast" popover="manual" ref={el=>{if(el&&!el.matches(':popover-open'))el.showPopover()}}>{notice}</div>}
  </div>
}

function SearchBox({run,cite}:{run:(q:string)=>Promise<Part[]>,cite:(p:Part)=>React.ReactNode}){
  const [result,set]=useState<Part[]>()
  const [msg,info]=useState('')
  return <><form className="search" onSubmit={async e=>{
    e.preventDefault();info('Searching…')
    try{set(await run(String(new FormData(e.currentTarget).get('q'))));info('')}catch(e){info((e as Error).message)}
  }}><input name="q" placeholder="Search by keyword or concept" autoFocus required/><button className="primary">Search</button></form>
    {msg||result?.map((p,i)=><div key={i} className="result">{cite(p)}<p>{p.text}</p></div>)}
    {!msg&&result?.length===0&&<p>No relevant results in the selected sources.</p>}
  </>
}
createRoot(document.getElementById('root')!).render(<MotionConfig reducedMotion="user"><App/></MotionConfig>)

