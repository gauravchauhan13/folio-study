import {useState,useEffect} from 'react'
import {ChevronLeft,ChevronRight,Download,ZoomIn,ZoomOut} from 'lucide-react'
import {List,Search} from 'lucide-react'
import {Rich} from './Content'
import {api,Page,Ref,Source,pageName} from './data'

export function Viewer({source,location}:{source:Source,location:Ref}){
  const [n,setN]=useState(location.n)
  const [outline,update]=useState<{n:number,title:string}[]>([])
  const [filter,search]=useState('')
  const [expanded,toggle]=useState(true)
  const [zoom,setZoom]=useState(1)
  const [data,set]=useState<Page>()
  const [error,fail]=useState('')
  const [tab,select]=useState(location.field==='notes'?'notes':'view')
  const path='/sources/'+source.id
  useEffect(()=>{api<{n:number,title:string}[]>(path+'/outline').then(update).catch(e=>fail(e.message))},[path])
  useEffect(()=>{
    let live=true
    set(undefined);fail("")
    api<Page>(path+'/pages/'+n).then(p=>{if(live)set(p)}).catch(e=>fail(e.message))
    return ()=>{live=false}
  },[n,path])
  function move(i:number){if(i>=1&&i<=source.count){setN(i);select('view');setZoom(1)}}
  const quote=n===location.n?location.quote:undefined
  const text=tab==='notes'?data?.notes:data?.text
  const index=quote&&text?text.indexOf(quote):-1
  const titles=outline.filter(p=>(p.n+' '+p.title).toLowerCase().includes(filter.toLowerCase()))
  return <>
    <div className="toolbar">
      <button title="Toggle outline" className="icon" aria-pressed={expanded} onClick={()=>toggle(!expanded)}><List/></button>
      <button className="icon" disabled={n===1} onClick={()=>move(n-1)} title="Previous"><ChevronLeft/></button>
      <label>{pageName(source)} <input className="page-input" aria-label="Page number" key={n} type="number" min={1} max={source.count} defaultValue={n} onKeyDown={e=>{if(e.key==='Enter')move(+e.currentTarget.value)}} onBlur={e=>move(+e.target.value)}/> of {source.count}</label>
      <button className="icon" disabled={n===source.count} onClick={()=>move(n+1)} title="Next"><ChevronRight/></button>
      <div className="space"/>
      <button title="Zoom out" className="icon" disabled={zoom<=1} onClick={()=>setZoom(zoom-.5)}><ZoomOut/></button>
      <button title="Zoom in" className="icon" disabled={zoom>=3} onClick={()=>setZoom(zoom+.5)}><ZoomIn/></button>
      <a className="icon" href={'/api'+path+'/original'} title="Download original" download><Download/></a>
    </div>
    <div className="reader">
    {expanded&&<aside className="outline">
      <label><Search/><input placeholder="Find a title" value={filter} onChange={e=>search(e.target.value)}/></label>
      {titles.map(p=><button key={p.n} className={p.n===n?'current':''} onClick={()=>move(p.n)}>
        <small>{p.n}</small><span>{p.title}</span>
      </button>)}
      {!titles.length&&<small>No matching titles</small>}
    </aside>}
    <div className="reader-body">
    <div className="tabs">
      <button className={tab==='view'?'active':''} onClick={()=>select('view')}>{source.preview==='pdf'?'Original page':source.preview==='outline'?'Outline':'Slide preview'}</button>
      <button className={tab==='text'?'active':''} onClick={()=>select('text')}>Extracted text</button>
      {source.preview!=='pdf'&&<button className={tab==='notes'?'active':''} onClick={()=>select('notes')}>Speaker notes</button>}
    </div>
    {error||!data?<p>{error||'Loading…'}</p>:<>
      {tab==='view'&&source.preview!=='outline'?<div className="viewport">
        {source.preview==='pdf'?<img alt={data.title} style={{width:zoom*100+'%'}} src={'/api'+path+'/image/'+n}/>:<div className="slide" style={{aspectRatio:data.ratio,width:zoom*100+'%',background:data.background}}>
          {data.boxes.map((b,i)=><div key={i} style={{position:'absolute',overflow:'hidden',left:b.x+'%',top:b.y+'%',width:b.w+'%',height:b.h+'%',fontSize:(b.size||1.85)+'cqw',background:b.bg,fontWeight:b.bold?700:400,color:b.color||'#222'}}>
            {b.text}
            {b.image&&<img alt="Slide illustration" src={'/api'+path+'/image/'+b.image}/>}
            {b.rows&&<table><tbody>{b.rows.map((r,j)=><tr key={j}>{r.map((cell,k)=><td key={k}>{cell}</td>)}</tr>)}</tbody></table>}
          </div>)}
        </div>}
      </div>:<div className="reading">{text?(index>=0&&quote?<>{text.slice(0,index)}<mark>{quote}</mark>{text.slice(index+quote.length)}</>:<Rich text={text}/>):tab==='notes'?'No speaker notes found.':'No searchable text on this page.'}</div>}
      {quote&&tab==='view'&&<div className="evidence"><b>Cited passage</b><Rich text={quote}/></div>}
      {source.preview!=='pdf'&&<p className="muted">{source.preview==='outline'?'Legacy PPT outline only.':'Reconstructed preview. Formatting and graphics can differ.'} Download the original for full fidelity.</p>}
    </>}
    </div></div>
  </>
}

