import {api,Entry,Source,Ref,pageName} from './data'

export const grades=['again','hard','good','easy'] as const
export type Grade=typeof grades[number]
export type Draft={front:string,back:string,topic?:string,source?:string|null,n?:number|null,field?:string,quote?:string}
export type Card=Draft & {id:string,seen:number,due:number,interval:number,streak:number,rating:Grade|null,paused:number,version:number,next:Record<Grade,number>}
export type ReviewData={cards:Card[],plan:{goal:number,exam:string|null},today:string,now:number,history:number[],streak:number,last:{id:number,card:string,at:number}|null}
export type ViewRef=(ref:Ref)=>void

export function schedulePath(id:string){return '/books/'+id+'/revision'}
export async function addCards(id:string,cards:Draft[]){
  return api<{added:number}>(schedulePath(id)+'/cards',{cards})
}
export function fromEntry(item:Entry):Draft[]{
  return item.parts.filter(p=>p.answer&&p.ref).map(p=>({
    front:p.text,back:p.answer!,source:p.ref!.source,n:p.ref!.n,field:p.ref!.field,quote:p.ref!.quote
  }))
}
export function citationFor(card:Draft,sources:Source[]){
  const source=sources.find(s=>s.id===card.source)
  return source&&card.n ? {label:source.name+' · '+pageName(source)+' '+card.n+(card.field==='notes'?' · Notes':''),
    ref:{source:source.id,n:card.n,field:card.field||'text',quote:card.quote}}:null
}
export const weak=(c:Card)=>c.rating==='again'||c.rating==='hard'
export function queue(cards:Card[],now:number){
  return cards.filter(c=>!c.paused&&c.due<=now).sort((a,b)=>
    Number(!a.seen)-Number(!b.seen)||Number(weak(b))-Number(weak(a))||a.due-b.due)
}
export function timeUntil(due:number,now:number){
  const seconds=due-now
  if(seconds<=0)return 'Due now'
  if(seconds<3600)return Math.ceil(seconds/60)+' min'
  if(seconds<86400)return Math.ceil(seconds/3600)+' hr'
  const days=Math.ceil(seconds/86400)
  return days===1?'1 day':days+' days'
}
export function calendar(date:string){
  return new Date(date+'T12:00:00')
}
export function localDay(seconds:number){
  const d=new Date(seconds*1000)
  return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
}

