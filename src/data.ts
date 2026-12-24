export type Book = {id:string,name:string,sample:number,subject:string,semester:string,files:number,pages:number,notes:number,updated:number|null}
export type Source = {id:string,name:string,count:number,gaps:number[],preview:string,unit:string}
export type Ref = {source:string,n:number,field:string,quote?:string}
export type Part = {text:string,heading?:string,ref?:Ref,answer?:string,branch?:number,topic?:string,formula?:boolean,context?:string}
export type Entry = {id:string,kind:string,title:string,parts:Part[],scope:string[],mode:string,created:number}
export type Notebook = Book & {sources:Source[],entries:Entry[]}
export type Box = {x:number,y:number,w:number,h:number,text?:string,rows?:string[][],image?:string,size?:number,color?:string,bold?:boolean,bg?:string}
export type Page = {title:string,text:string,notes:string,boxes:Box[],ratio:number,background:string}
export async function api<T>(url:string, body?:unknown, method=body?'POST':'GET'):Promise<T>{
  const form = body instanceof FormData
  const r = await fetch('/api'+url,{method,headers:form?{}:{'Content-Type':'application/json'},body:form?body:JSON.stringify(body)})
  if(!r.ok){
    const error = await r.json().catch(()=>({}))
    throw Error(typeof error.detail==='string'?error.detail:'Request failed. Please try again.')
  }
  return r.json()
}
export const pageName = (s:Source) => s.preview==='pdf'?'Page':'Slide'
export const plain = (e:Entry,sources:Source[]) => e.parts.map(p=>{
  const s=sources.find(x=>x.id===p.ref?.source)
  return (p.topic?'## '+p.topic+'\n':'')+(p.heading?p.heading+'\n':'')+(p.formula?'$'+p.text+'$':p.text)+(p.context?'\n'+p.context:'')+(p.answer?'\nAnswer — '+p.answer:'')+(s&&p.ref?' ['+s.name+' · '+pageName(s)+' '+p.ref.n+(p.ref.field==='notes'?' · Notes':'')+']':'')
}).join('\n\n')

