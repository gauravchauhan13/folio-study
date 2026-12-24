import {useState} from 'react'
import {ChevronRight,RotateCcw} from 'lucide-react'
import {Part,Entry} from './data'
export function Practice({item,source}:{item:Entry,source:(p:Part)=>React.ReactNode}){
  const [n,next]=useState(0)
  const [show,reveal]=useState(false)
  const [score,setScore]=useState(0)
  const [value,change]=useState('')
  const quiz=item.kind==='quiz'
  const part=item.parts[n]
  const correct=value.trim().toLowerCase()===part?.answer?.toLowerCase()
  function check(){if(correct)setScore(score+1);reveal(true)}
  function go(i:number){next(i);reveal(false);change('')}
  return !part?<div className="practice"><h2>{quiz?score+' / '+item.parts.length+' correct':'Deck complete'}</h2>
    <button className="primary" onClick={()=>{go(0);setScore(0)}}><RotateCcw/> Try again</button></div>:<>
    <div className="progress"><span style={{width:(n+1)*100/item.parts.length+'%'}}/></div>
    <span className="muted">{n+1} of {item.parts.length} · Fill in the blank</span>
    <div className="practice"><h3>{part.text}</h3>
    {show?<><strong>{quiz?(correct?'Correct! ':'Answer · '):''}{part.answer}</strong>{source(part)}
      <button className="primary" onClick={()=>go(n+1)}>{n+1===item.parts.length?'Finish':'Next'} <ChevronRight/></button></>:
      quiz?<form onSubmit={e=>{e.preventDefault();check()}}><input autoFocus required placeholder="Your answer" value={value} onChange={e=>change(e.target.value)}/><button className="primary">Check answer</button></form>:
      <button onClick={check} className="primary">Reveal answer</button>}
    </div></>
}

