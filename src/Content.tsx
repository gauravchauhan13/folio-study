import {useState} from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import {motion} from 'motion/react'
import {BookOpen,FileDown,Printer,ChevronRight} from 'lucide-react'
import {Entry,Part,Source,plain} from './data'

export function Rich({text,inline=false}:{text:string,inline?:boolean}){
  return <div className={inline?'rich inline':'rich'}>
    <Markdown remarkPlugins={[remarkGfm,remarkMath]} rehypePlugins={[rehypeKatex]}
      components={{img:({alt})=><span>{alt}</span>,a:({children})=><span>{children}</span>}}>
      {text}
    </Markdown>
  </div>
}

export function Formula({part}:{part:Part}){
  return <div><Rich text={'$$\n'+part.text+'\n$$'}/>
    <code className="formula-raw">{part.text}</code>
    {part.context&&<p>{part.context}</p>}</div>
}

export function MindMap({entry,source}:{entry:Entry,source:(part:Part)=>React.ReactNode}){
  const [active,select]=useState(entry.parts[0])
  const [shown,set]=useState(active.branch)
  const branches=[...new Set(entry.parts.map(p=>p.branch))]
  return <div className="mindmap">
    <div className="tree">
      <h3><BookOpen/> Selected sources</h3>
      {branches.map((id,i)=>{
        const group=entry.parts.filter(p=>p.branch===id)
        return <div className={'branch tone-'+i%4} key={id}>
          <button aria-expanded={shown===id} onClick={()=>{set(shown===id?undefined:id);select(group[0])}}>
            <ChevronRight/>{group[0].topic}<small>{group.length}</small>
          </button>
          {shown===id&&<motion.div initial={{opacity:0,x:-5}} animate={{opacity:1,x:0}}>
            {group.map((p,j)=><button key={j} className={active===p?'leaf picked':'leaf'} onClick={()=>select(p)}>{p.heading}</button>)}
          </motion.div>}
        </div>
      })}
    </div>
    <div className="leaf-detail"><h3>{active.heading}</h3><Rich text={active.text}/>{source(active)}</div>
  </div>
}

function download(blob:Blob,name:string){
  const href=URL.createObjectURL(blob)
  const link=document.createElement('a')
  link.download=name;link.href=href;link.click()
  setTimeout(()=>URL.revokeObjectURL(href),5000)
}

export function Exports({entry,sources}:{entry:Entry,sources:Source[]}){
  const [problem,fail]=useState('')
  const [busy,wait]=useState(false)
  const name=entry.title.replace(/[\\/:*?"<>|]/g,'-').slice(0,100)
  async function word(){
    wait(true)
    try{
      const {Document,Paragraph,Packer,HeadingLevel}=await import('docx')
      const children=[new Paragraph({text:entry.title,heading:HeadingLevel.TITLE})]
      for(const p of entry.parts){
        if(p.heading)children.push(new Paragraph({text:p.heading,heading:HeadingLevel.HEADING_2}))
        const body=plain({...entry,parts:[{...p,heading:undefined}]},sources)
        children.push(...body.split('\n').map(text=>new Paragraph({text,spacing:{after:140}})))
      }
      download(await Packer.toBlob(new Document({sections:[{children}]})),name+'.docx')
    }catch{fail('Could not create Word document. Try Markdown.')}
    finally{wait(false)}
  }
  return <div className="exports">
    <button onClick={()=>download(new Blob(['# '+entry.title+'\n\n'+plain(entry,sources)],{type:'text/markdown;charset=utf-8'}),name+'.md')}><FileDown/>Markdown</button>
    <button disabled={busy} onClick={word}><FileDown/>{busy?'Preparing…':'Word'}</button>
    <button onClick={()=>window.print()}><Printer/>Print / PDF</button>{problem}
  </div>
}

