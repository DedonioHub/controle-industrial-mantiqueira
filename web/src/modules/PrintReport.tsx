import {useTabDraft} from '../lib/usePersistentDraft'
import {useState, type ReactNode} from 'react'
import {createPortal,flushSync} from 'react-dom'
import {Printer} from 'lucide-react'
import BrandLogo from '../BrandLogo'
import './print.css'

export const fmt=(v:number)=>Number(v).toLocaleString('pt-BR',{maximumFractionDigits:5})
export const br=(v:string)=>v?v.slice(0,10).split('-').reverse().join('/'):'—'
export const period=(a:string,b:string)=>a===b?br(a):br(a)+' a '+br(b)
export const localDay=()=>new Date().toLocaleDateString('sv-SE')

export function Grid({title,columns,rows}:{title:string;columns:string[];rows:ReactNode[][]}){
  return <><h3>{title}</h3>{rows.length?<table><thead><tr>{columns.map(c=><th key={c}>{c}</th>)}</tr></thead>
    <tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v??'—'}</td>)}</tr>)}</tbody></table>:<p>Sem registros.</p>}</>
}

type Props={title:string;subtitle:string;build:()=>ReactNode|Promise<ReactNode>;disabled?:boolean;compact?:boolean}
export function PrintReport({title,subtitle,build,disabled,compact}:Props){
  const [busy,setBusy]=useState(false)
  const [page,setPage]=useState<ReactNode>(null)
  async function print(){
    setBusy(true)
    const previous=document.title
    try{
      const content=await build()
      const now=new Date().toLocaleString('pt-BR')
      flushSync(()=>setPage(<table id="mp-print"><thead><tr><td><header>
        <div><BrandLogo/></div><section><small>MANTIQUEIRA PET</small><h1>{title}</h1>{subtitle}</section>
      </header></td></tr></thead><tbody><tr><td>{content}</td></tr></tbody>
      <tfoot><tr><td><footer>Mantiqueira Pet · Maria da Fé, MG <span>Emitido em {now}</span></footer></td></tr></tfoot></table>))
      document.title=('Mantiqueira Pet - '+title+' - '+subtitle).replace(/[\\/:*?"<>|]/g,'-')
      await Promise.all(Array.from(document.querySelectorAll<HTMLImageElement>("#mp-print img"),image=>image.decode()))
      window.print()
    }catch(e){window.alert('Falha ao preparar o relatório. '+(e instanceof Error?e.message:'Verifique a conexão e tente novamente.'))}
    finally{document.title=previous;setPage(null);setBusy(false)}
  }
  return <><button type="button" className={compact?'small-action':'secondary-button'} title="Imprimir ou escolher Salvar como PDF no destino" aria-label={'Imprimir ou salvar em PDF — '+title} disabled={busy||disabled} onClick={print}>
    <Printer size={15}/>{busy?'Preparando…':compact?'PDF':'Imprimir / PDF'}</button>{page&&createPortal(page,document.body)}</>
}

export function RangeReport({title,initial=localDay(),monthly,until,build}:{title:string;initial?:string;until?:string;monthly?:boolean;build:(a:string,b:string)=>Promise<ReactNode>}){
  const scope='report:'+title+':'+initial
  const [a,setA]=useTabDraft(scope+':start',monthly?initial.slice(0,7)+'-01':initial)
  const [b,setB]=useTabDraft(scope+':end',until||(monthly?last(initial):initial))
  function last(day:string){const [y,m]=day.split('-').map(Number);return day.slice(0,7)+'-'+new Date(y,m,0).getDate()}
  return <div className="mp-range">
    {monthly&&<label>Mês de produção<input type="month" value={a.slice(0,7)} onChange={e=>{if(e.target.value){setA(e.target.value+'-01');setB(last(e.target.value))}}}/></label>}
    <label>Imprimir de<input type="date" value={a} onChange={e=>setA(e.target.value)}/></label>
    <label>Até<input type="date" value={b} onChange={e=>setB(e.target.value)}/></label>
    <PrintReport title={title} subtitle={period(a,b)} disabled={!a||!b||a>b} build={()=>build(a,b)}/>
    {a>b&&<small>Revise as datas.</small>}
  </div>
}
