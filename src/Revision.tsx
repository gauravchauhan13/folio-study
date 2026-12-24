import {useEffect,useState,useRef} from 'react'
import {motion} from 'motion/react'
import {ArrowLeft,ArrowRight,BookOpen,CalendarDays,ChevronRight,CircleCheck,Flame,Layers,LoaderCircle,Pause,PenLine,Play,Plus,Search,Settings2,Sparkles,Target,Trash2,Undo2,X} from 'lucide-react'
import {api,Notebook,Source} from './data'
import {Rich} from './Content'
import {addCards,Card,Draft,Grade,ReviewData,ViewRef,grades,schedulePath,queue,weak,citationFor,timeUntil,localDay,calendar} from './revisionData'
import './revision.css'

function RecallArt(){
  return <svg className="recall-art" viewBox="0 0 300 230" fill="none" aria-hidden>
    <defs>
      <linearGradient id="purple" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#a98afd"/><stop offset="1" stopColor="#6c51de"/></linearGradient>
      <linearGradient id="front" x1="0" y1="0" x2="0.5" y2="1"><stop stopColor="#fff"/><stop offset="1" stopColor="#fcfaff"/></linearGradient>
    </defs>
    <ellipse cx="159" cy="205" rx="98" ry="10" fill="#6043ae" opacity=".12"/>
    <circle cx="155" cy="111" r="101" stroke="#ad94ec" strokeDasharray="4 8" strokeWidth="1.6"/>
    <path d="M50 42q4 15 17 18-13 3-17 18-3-15-17-18 14-3 17-18M247 37q2 9 11 11-9 2-11 11-3-9-11-11 8-2 11-11" fill="#8567ed"/>
    <circle cx="95" cy="25" r="5" fill="#f8a85c"/>
    <motion.g initial={{y:5}} animate={{y:0}} transition={{duration:.5}}>
      <rect x="60" y="68" width="159" height="117" rx="17" transform="rotate(-19 139 126)" fill="#6547cc"/>
      <rect x="75" y="52" width="157" height="121" rx="17" transform="rotate(-6 153 113)" fill="url(#purple)"/>
      <g transform="rotate(11 163 125)">
        <rect x="88" y="70" width="161" height="117" rx="17" fill="#cdbef8"/>
        <rect x="88" y="64" width="161" height="117" rx="17" fill="url(#front)" stroke="#ded1ff" strokeWidth="1.5"/>
        <rect x="106" y="83" height="18" width="40" rx="9" fill="#ede9ff"/>
        <rect x="113" y="90" height="4" width="26" rx="2" fill="#8e73e8"/>
        <path d="M110 121h107m-107 15h82m-82 15h52" stroke="#d2c8f1" strokeWidth="7" strokeLinecap="round"/>
      </g>
      <circle cx="225" cy="166" r="35" fill="#198e7d"/>
      <circle cx="225" cy="162" r="35" fill="#37c9ac"/>
      <path d="m210 162 10 11 21-23" stroke="white" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
    </motion.g>
    <path d="M41 137q3 13 15 15-12 3-15 15-3-12-15-15 12-2 15-15" fill="#ffad54"/>
  </svg>
}

function Citation({card,sources,view}:{card:Draft,sources:Source[],view:ViewRef}){
  const link=citationFor(card,sources)
  return link?<button className="cite-long" onClick={()=>view(link.ref)}><BookOpen/>{link.label}</button>:null
}

type Props={book:Notebook,selected:string[],view:ViewRef,back:()=>void,notice:(message:string)=>void}
type Panel='home'|'review'|'practice'|'plan'|'suggest'|'edit'|'manage'|'done'
type Filter='all'|'weak'|'due'|'paused'|'new'

export function Revision({book,selected,view,back,notice}:Props){
  const path=schedulePath(book.id)
  const [data,set]=useState<ReviewData>()
  const [panel,go]=useState<Panel>('home')
  const [filter,limit]=useState<Filter>('all')
  const [search,query]=useState('')
  const [scope,group]=useState('')
  const [busy,wait]=useState(false)
  const [problem,fail]=useState('')
  const [session,deck]=useState<string[]>([])
  const [revealed,reveal]=useState(false)
  const [undoIds,record]=useState<number[]>([])
  const [completed,finish]=useState(0)
  const [drafts,draft]=useState<Draft[]>([])
  const [editing,edit]=useState<Card>()
  const [count,amount]=useState(15)
  const [confirm,remove]=useState(false)
  const container=useRef<HTMLDivElement>(null)
  const request=useRef(0)
  const sources=book.sources
  const chosen=sources.filter(s=>selected.includes(s.id))
  const total=chosen.reduce((n,s)=>n+s.count,0), gaps=chosen.reduce((n,s)=>n+s.gaps.length,0)
  function accept(next:ReviewData){request.current++;set(next)}
  async function reload(){
    const id=++request.current
    const next=await api<ReviewData>(path)
    if(id===request.current)accept(next)
  }
  useEffect(()=>{
    const refresh=()=>{if(!document.hidden)reload().catch(e=>fail(e.message))}
    refresh()
    const timer=setInterval(refresh,30000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
  },[path])
  useEffect(()=>{container.current?.scrollTo({top:0});fail('');remove(false)},[panel])
  async function run(task:()=>Promise<void>){
    if(busy)return
    wait(true);fail('')
    try{await task()}catch(e){fail((e as Error).message);await reload().catch(()=>{})}
    finally{wait(false)}
  }
  const all=data?.cards||[]
  const active=all.filter(c=>!c.paused)
  const now=data?.now||0
  const due=queue(active,now)
  const difficult=active.filter(weak)
  const focus=difficult.find(c=>c.topic?.trim())
  const fresh=active.filter(c=>!c.seen)
  const today=data?.history[6]||0
  const goal=data?.plan.goal||15
  const next=active.filter(c=>c.due>now).sort((a,b)=>a.due-b.due)[0]
  const progress=Math.min(100,100*today/goal)
  const remaining=Math.max(1,goal-today)
  const batch=due.slice(0,today>=goal?goal:remaining)
  const current=all.find(c=>c.id===session[0])
  const canUndo=!!data?.last && data.last.id===undoIds.at(-1)
  const trial=panel==='practice'
  const exam=data?.plan.exam
  const days=exam&&data?Math.round((calendar(exam).getTime()-calendar(data.today).getTime())/86400000):null
  const studyDays=days!==null&&days>0?days:1
  const perDay=Math.ceil(fresh.length/studyDays)
  const units=[...new Set(sources.map(s=>s.unit).filter(Boolean))]
  const sourceUnits=new Map(sources.map(s=>[s.id,s.unit]))
  const shown=all.filter(c=>(!scope||scope===c.source||scope==='manual'&&!c.source||
    (c.source&&scope==='unit:'+sourceUnits.get(c.source)))&&
    (filter==='all'||filter==='paused'&&c.paused||filter==='weak'&&!c.paused&&weak(c)||filter==='new'&&!c.paused&&!c.seen||filter==='due'&&!c.paused&&c.due<=now)&&
    (c.front+' '+c.back+' '+c.topic).toLowerCase().includes(search.toLowerCase()))
  function manage(f:Filter){limit(f);group('');query('');go('manage')}
  function start(cards:Card[],practice=false){
    record([]);deck(cards.map(c=>c.id));reveal(false);finish(0);go(practice?'practice':'review')
  }
  function nextCard(){
    finish(n=>n+1);reveal(false);deck(session.slice(1))
    if(session.length<=1)go('done')
  }
  function rate(grade:Grade){
    if(!current||!revealed||trial)return
    run(async()=>{
      const result=await api<ReviewData>(path+'/cards/'+current.id+'/rate',{grade,version:current.version})
      accept(result)
      if(result.last)record(prev=>[...prev,result.last!.id])
      nextCard()
    })
  }
  function undo(){
    if(!data?.last||!completed||!canUndo)return
    const event=data.last
    run(async()=>{
      accept(await api<ReviewData>(path+'/undo/'+event.id,{}))
      record(prev=>prev.slice(0,-1));finish(n=>n-1);deck([event.card,...session]);go('review');reveal(true)
    })
  }
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(document.querySelector('dialog[open]')||busy||!current||!['review','practice'].includes(panel)||e.ctrlKey||e.altKey||e.metaKey||e.repeat)return
      if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){
        e.preventDefault()
        if(!revealed)reveal(true)
        else if(trial)nextCard()
      }else if(revealed&&/^[1-4]$/.test(e.key))rate(grades[Number(e.key)-1])
    }
    document.addEventListener('keydown',key)
    return ()=>document.removeEventListener('keydown',key)
  })
  function editCard(card?:Card){edit(card);go('edit')}
  function suggest(){
    run(async()=>{
      const cards=await api<Draft[]>(path+'/suggest',{sources:selected,count})
      if(!cards.length)throw Error('No new cards found in your selection. Try other sources or write a card.')
      draft(cards)
    })
  }
  function save(cards:Draft[]){
    run(async()=>{
      const {added}=await addCards(book.id,cards)
      await reload()
      notice(added?added+' new card'+(added===1?'':'s')+' added':'These cards are already in revision.')
      draft([]);go('home')
    })
  }
  function change(card:Card,body:object){
    return run(async()=>{accept(await api<ReviewData>(path+'/cards/'+card.id,{version:card.version,...body},'PATCH'))})
  }
  const top=<div className="rev-top"><button onClick={()=>panel==='home'?back():go('home')} disabled={busy}><ArrowLeft/>{panel==='home'?'Workspace':'Revision'}</button>
    <div className="space"/>
    {panel==='home'&&<><button className="secondary" onClick={()=>go('plan')}><Settings2/>Study plan</button>
      <button className="primary" onClick={()=>{draft([]);go('suggest')}}><Plus/>Add cards</button></>}
  </div>
  if(!data)return <div className="loading">{problem||'Opening revision…'}</div>
  return <div ref={container} className="revision">
    <div className="rev-wrap">
      {top}
      {problem&&<div className="rev-error" role="alert">{problem}<button title="Dismiss" onClick={()=>fail('')}><X/></button></div>}
      {panel==='home'&&<>
        <div className="rev-heading"><h1>Daily revision</h1><span><Flame/>{data.streak} day streak</span></div>
        <div className="rev-grid">
          <div className="review-banner"><RecallArt/>
            <div className="rev-kicker"><Layers/>{book.name}</div>
            <h2>{!all.length?'Start your first deck':!active.length?'All cards paused':due.length?batch.length+' card'+(batch.length===1?'':'s')+' ready':'You’re caught up'}</h2>
            <p>{!all.length?'Turn your sources into flashcards. Rate each answer to plan your next review.':!active.length?'Resume cards from your deck to bring them back.':due.length?
              (due.length-fresh.length)+' due for review · '+fresh.length+' new · About '+Math.max(1,Math.ceil(batch.length*.5))+' min this session':
              'Your next review is in '+(next?timeUntil(next.due,now):'a few days')+'. Practice early without changing your schedule.'}</p>
            <button className="primary" onClick={()=>!all.length?go('suggest'):!active.length?manage('paused'):batch.length?start(batch):start(active.slice(0,goal),true)}>
              {!all.length?'Build my deck':!active.length?'Manage cards':batch.length?(today>=goal?'Review more':'Start review'):'Practice now'}<ArrowRight/></button>
          </div>
          <div className="rev-box daily">
            <div className="row"><h3><Target/>Today’s goal</h3><button className="icon" title="Edit daily goal" onClick={()=>go('plan')}><PenLine/></button></div>
            <div className="ring-wrap">
              <div className="ring" style={{background:'conic-gradient(var(--brand) '+progress+'%,var(--hover) 0)'}}><b>{Math.round(progress)}%</b></div>
              <div><strong>{today} / {goal}</strong><p>reviews completed</p></div>
            </div>
            <div className="exam-date"><CalendarDays/>{days===null?<button onClick={()=>go('plan')}>Set an exam date</button>:days<0?'Exam date passed':days===0?'Exam today':days+' days until your exam'}</div>
          </div>
          <div className="rev-box">
            <div className="row"><h3><Layers/>Your deck</h3><button className="text-link" onClick={()=>manage('all')}>All cards ({all.length}) <ChevronRight/></button></div>
            <div className="deck-stats">
              <button onClick={()=>manage('new')}><i/>{fresh.length}<small>New</small></button>
              <button onClick={()=>manage('weak')}><i/>{difficult.length}<small>Needs work</small></button>
              <button onClick={()=>manage('all')}><i/>{active.filter(c=>c.streak>=2).length}<small>Two or more recalls</small></button>
            </div>
            <div className="tip">
              <Sparkles/>
              <p>{difficult.length?(focus?'Focus on '+focus.topic+'. ':'')+'You marked '+difficult.length+(difficult.length===1?' card':' cards')+' Again or Hard. Practice early to revisit these without rescheduling.':fresh.length&&days!==null&&days>0?'Aim for '+perDay+' new cards a day to see each one before the exam.':!all.length?'Begin with a few cards from each unit. The schedule adapts to your ratings.':'Review older cards before starting new ones. Use Again if you needed a hint.'}</p>
            </div>
            {difficult.length>0&&<button className="text-link weak-link" onClick={()=>start(difficult.slice(0,goal),true)}>Practice difficult cards <ArrowRight/></button>}
          </div>
          <div className="rev-box">
            <h3><CalendarDays/>Next 7 days</h3>
            <Forecast cards={active} data={data}/>
            <p className="muted">Scheduled reviews only. New cards are separate.</p>
          </div>
        </div>
        <div className="rev-box focus-list">
          <div className="row"><h3><BookOpen/>Revision by source</h3><button className="text-link" onClick={()=>editCard()}>Write a card <Plus/></button></div>
          <SourceProgress sources={sources} cards={active} now={now} choose={id=>{manage('all');group(id)}}/>
          <p className="muted">Card progress covers your revision deck. {total-gaps} of {total} selected pages have searchable text{gaps>0?' · '+gaps+' need manual review':''}.</p>
        </div>
      </>}
      {panel==='plan'&&<form className="rev-box rev-form" onSubmit={e=>{
        e.preventDefault();const f=new FormData(e.currentTarget)
        run(async()=>{
          accept(await api<ReviewData>(path+'/plan',{goal:Number(f.get('goal')),exam:f.get('exam')||null},'PUT'))
          go('home');notice('Study plan saved')
        })
      }}>
        <h2>Personal study plan</h2>
        <p>Set a daily review goal for {book.name}. Your plan includes every active card in this notebook.</p>
        <label>Daily reviews<input name="goal" type="number" min={1} max={200} defaultValue={goal} required/></label>
        <label>Exam date (optional)<input name="exam" type="date" defaultValue={exam||''}/></label>
        <p>A final review is brought forward to the day before your exam for cards that would otherwise come due later. Clear the date to return to regular scheduling.</p>
        <button className="primary" disabled={busy}>Save plan</button>
      </form>}
      {panel==='suggest'&&<div className="rev-box build-deck">
        <div className="row"><h2>Add revision cards</h2><button className="secondary" onClick={()=>editCard()}><PenLine/>Write a card</button></div>
        <p className="muted">Choose your sources in the workspace. Review each suggested prompt and edit its answer before adding it.</p>
        <div className="draft-bar"><div><b>{chosen.length} selected sources</b><p>{total-gaps} searchable pages · {gaps} without readable text</p></div>
          <select aria-label="Number of cards" value={count} onChange={e=>amount(+e.target.value)}>
            {[5,10,15,30,60].map(n=><option key={n} value={n}>Up to {n} cards</option>)}
          </select>
          <button className="primary" onClick={suggest} disabled={busy||!chosen.length||!!drafts.length}>{busy?<LoaderCircle className="spin"/>:<Sparkles/>}Suggest cards</button>
        </div>
        {!chosen.length&&<button className="text-link" onClick={back}>Select sources <ArrowRight/></button>}
        {drafts.length>0&&<>
          <div className="row selection"><button className="text-link" onClick={()=>draft([])}>Discard drafts</button>
            <button className="primary" disabled={busy||drafts.some(d=>!d.front.trim()||!d.back.trim())} onClick={()=>save(drafts)}>Add {drafts.length} to revision</button></div>
          {drafts.map((d,i)=><div className="draft" key={d.source+'-'+d.n}>
            <div className="row"><Citation card={d} sources={sources} view={view}/><button title="Remove draft" className="icon" onClick={()=>draft(drafts.filter((_,idx)=>idx!==i))}><X/></button></div>
            <textarea aria-label={'Prompt '+(i+1)} rows={2} value={d.front} maxLength={1500} onChange={e=>draft(drafts.map((v,j)=>j===i?{...v,front:e.target.value}:v))}/>
            <input aria-label={'Answer '+(i+1)} maxLength={4000} value={d.back} onChange={e=>draft(drafts.map((v,j)=>j===i?{...v,back:e.target.value}:v))}/>
          </div>)}
        </>}
      </div>}
      {panel==='edit'&&<form className="rev-box rev-form" onSubmit={e=>{
        e.preventDefault()
        const f=new FormData(e.currentTarget)
        const content={front:String(f.get('front')).trim(),back:String(f.get('back')).trim(),topic:String(f.get('topic')).trim()}
        if(!content.front||!content.back)return fail('Both sides need text.')
        if(!editing)return save([content])
        run(async()=>{
          accept(await api<ReviewData>(path+'/cards/'+editing.id,{version:editing.version,content},'PATCH'))
          go('manage')
        })
      }}>
        <h2>{editing?'Edit flashcard':'Write a flashcard'}</h2>
        {editing&&<Citation card={editing} sources={sources} view={view}/>}
        <label>Topic<input name="topic" defaultValue={editing?.topic} maxLength={150}/></label>
        <label>Question<textarea name="front" rows={3} defaultValue={editing?.front} maxLength={1500} required/></label>
        <label>Answer<textarea name="back" rows={4} defaultValue={editing?.back} maxLength={4000} required/></label>
        <div className="row">
          {editing&&<button type="button" className="delete-link" onClick={()=>{
            if(!confirm)return remove(true)
            run(async()=>{accept(await api<ReviewData>(path+'/cards/'+editing.id,undefined,'DELETE'));go('manage')})
          }} disabled={busy}><Trash2/>{confirm?'Confirm deletion':'Delete card'}</button>}
          <button className="primary" disabled={busy}>Save card</button>
        </div>
        {confirm&&<p>This also removes the review history for this card.</p>}
      </form>}
      {panel==='manage'&&<div className="rev-box card-library">
        <div className="row"><h2>Revision cards ({shown.length})</h2><button className="secondary" onClick={()=>editCard()}><Plus/>Write a card</button></div>
        <div className="filters">
          <label><Search/><input aria-label="Search cards" placeholder="Find a card" value={search} onChange={e=>query(e.target.value)}/></label>
          <select aria-label="Review status" value={filter} onChange={e=>limit(e.target.value as Filter)}>
            <option value="all">All cards</option><option value="new">New</option><option value="due">Ready now</option><option value="weak">Needs work</option><option value="paused">Paused</option>
          </select>
          <select aria-label="Card source" value={scope} onChange={e=>group(e.target.value)}>
            <option value="">All sources</option><option value="manual">My own cards</option>
            {units.map(unit=><option key={unit} value={'unit:'+unit}>{unit} · All files</option>)}
            {sources.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        {!!shown.some(c=>!c.paused)&&<button className="text-link" onClick={()=>start(shown.filter(c=>!c.paused),true)}><Play/>Practice these cards without rescheduling</button>}
        {shown.map(c=><div className="manage-card" key={c.id}>
          <div><p>{c.front}</p><b>{c.back}</b>
            <div><Citation card={c} sources={sources} view={view}/> <span className="muted">{c.paused?'Paused':c.seen?timeUntil(c.due,now):'New'}</span></div>
          </div>
          <button className="icon" title={c.paused?'Resume card':'Pause card'} disabled={busy} onClick={()=>change(c,{paused:!c.paused})}>{c.paused?<Play/>:<Pause/>}</button>
          <button className="icon" title="Edit card" onClick={()=>editCard(c)}><PenLine/></button>
        </div>)}
        {!shown.length&&<p className="empty">No cards here yet.</p>}
      </div>}
      {(panel==='review'||trial)&&current&&<div className="session">
        <div className="row"><b>{trial?'Practice only':'Scheduled review'}</b><span>Card {completed+1} of {completed+session.length}</span></div>
        <div className="progress"><span style={{width:completed/(completed+session.length)*100+'%'}}/></div>
        <motion.div key={current.id} className="rev-box recall" initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
          <small>{current.topic||'Recall from memory'}</small>
          <div className="prompt-text"><Rich text={current.front}/></div>
          {!revealed?<button className="primary" onClick={e=>{e.currentTarget.blur();reveal(true)}}>Reveal answer <kbd>Space</kbd></button>:
          <motion.div className="answer-side" initial={{opacity:0}} animate={{opacity:1}}>
            <div className="answer-text"><Rich text={current.back}/></div>
            <Citation card={current} sources={sources} view={view}/>
            {trial?<button className="primary" onClick={nextCard}>Next card <ArrowRight/></button>:<>
              <p>How well did you remember?</p>
              <div className="ratings">{grades.map((grade,i)=><button className={grade} key={grade} disabled={busy} onClick={()=>rate(grade)}>
                <b>{grade}<kbd>{i+1}</kbd></b><span>{timeUntil(current.next[grade],now)}</span></button>)}</div>
            </>}
          </motion.div>}
        </motion.div>
        <div className="row">
          <p className="muted">{trial?'Practice leaves your schedule unchanged.':'Your rating sets the next review.'}</p>
          {!trial&&completed>0&&canUndo&&<button className="text-link" onClick={undo} disabled={busy}><Undo2/>Undo rating</button>}
        </div>
      </div>}
      {panel==='done'&&<div className="rev-box session-done">
        <CircleCheck/><h2>Session complete</h2><p>{completed} card{completed===1?'':'s'} reviewed.</p>
        <button className="primary" onClick={()=>go('home')}>Back to revision <ArrowRight/></button>
        {canUndo&&<button className="text-link" onClick={undo} disabled={busy}><Undo2/>Undo rating</button>}
      </div>}
      {(panel==='review'||trial)&&!current&&<p>This card is no longer available. Return to your revision plan.</p>}
    </div>
  </div>
}

function Forecast({cards,data}:{cards:Card[],data:ReviewData}){
  const days=Array.from({length:7},(_,i)=>{
    const day=calendar(data.today)
    day.setDate(day.getDate()+i)
    const id=localDay(day.getTime()/1000)
    return {label:i===0?'Today':day.toLocaleDateString('en',{weekday:'short'}),count:cards.filter(c=>c.seen&&(i===0?localDay(c.due)<=id:localDay(c.due)===id)).length}
  })
  const max=Math.max(1,...days.map(d=>d.count))
  return <div className="forecast">{days.map(d=><div key={d.label}>
    <b>{d.count}</b><span style={{height:4+56*d.count/max}}/><small>{d.label}</small>
  </div>)}</div>
}

function SourceProgress({sources,cards,now,choose}:{sources:Source[],cards:Card[],now:number,choose:(id:string)=>void}){
  const items=[...sources.map(s=>({name:(s.unit?s.unit+' · ':'')+s.name,id:s.id})),{name:'My own cards',id:'manual'}].map(item=>{
    const set=cards.filter(c=>(c.source||'manual')===item.id)
    return {...item,total:set.length,seen:set.filter(c=>c.seen).length,weak:set.filter(weak).length,due:set.filter(c=>c.due<=now).length}
  }).filter(item=>item.total).sort((a,b)=>b.weak-a.weak||b.due-a.due)
  if(!items.length)return <p className="empty">Add cards to see which sources need more practice.</p>
  return <div className="source-progress">{items.map(item=><button key={item.id} onClick={()=>choose(item.id)}>
    <span>{item.name}</span><div className="progress"><span style={{width:100*item.seen/item.total+'%'}}/></div>
    <small>{item.seen}/{item.total} reviewed · {item.weak} need work</small><ChevronRight/>
  </button>)}</div>
}

